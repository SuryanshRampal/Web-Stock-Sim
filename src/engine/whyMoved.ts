// Splits a share's move over some days into its causes: the whole market, the price of oil,
// news about the company, its dividends, and whatever is left. The parts always add up to
// the real move.
//
// It only uses what a player could work out from published prices and news, never the
// hidden numbers behind them. So it is a good guess, just like it would be in real life.

import { stocks } from '../data/stocks.ts'
import { DAYS_PER_QUARTER } from './calendar.ts'
import type { Company } from './company.ts'
import { pastNews, shortName, surprise, type Story } from './companyNews.ts'
import { announcedPayments } from './dividends.ts'
import { formatRupees } from './format.ts'
import type { Portfolio } from './portfolio.ts'
import { explainResult } from './resultReasons.ts'
import { measureBeta } from './shareMarket.ts'
import type { World } from './world.ts'

export type Cause = 'market' | 'oil' | 'news' | 'dividend' | 'none'

export interface Part {
  cause: Cause
  percent: number // rounded to one decimal, like all the others, so they add up on the page too
  note: string
}

export interface Move {
  symbol: string
  name: string
  total: number // percent
  parts: Part[]
  meaning: string // what to learn from it, in one or two sentences
}

// Something the company did, or that happened to its business.
interface NewsDay {
  day: number // when the price reacted
  headline: string
  move: number // what it did to the price, without the market and oil
  result: 'good' | 'bad' | null // how the profit looks at first sight, or null if it isn't about results
  reason: string | null // why the price moved after results, if it moved enough to need one
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const roundOff = (value: number) => Math.round(value * 10) / 10 || 0 // "|| 0" turns -0 into 0

// Every daily change, so that change[5] is what happened on day 5. Changes measured like
// this (as logarithms) can be added up, which ordinary percentages can't.
const dailyChanges = (values: number[]) => values.map((value, day) => (day === 0 ? 0 : Math.log(value / values[day - 1])))

// "from" is the last day before the move started, and "to" is the last day of it.
export function whyItMoved(world: World, symbol: string, from: number, to: number): Move {
  const { now, market } = world
  const position = now.companies.findIndex((company) => company.symbol === symbol)
  const company = now.companies[position]
  const { prices } = market.shares[position]
  const usesOil = company.kind === 'oil' || company.kind === 'group'

  // How strongly the share follows the market. This is the beta on the company's page.
  // Oil is measured in the same way, on what is left without the market.
  const beta = measureBeta(prices, market.index)
  const withoutMarket = prices.map((price, day) => price / market.index[day] ** beta)
  const oilBeta = usesOil ? measureBeta(withoutMarket, market.oil) : 0

  const share = dailyChanges(prices)
  const fromMarket = dailyChanges(market.index).map((change) => change * beta)
  const fromOil = dailyChanges(market.oil).map((change) => change * oilBeta)
  const left = share.map((change, day) => change - fromMarket[day] - fromOil[day])
  const inside = ({ day }: { day: number }) => day > from && day <= to
  const news = newsDays(world, position, left).filter(inside)
  // On the day a dividend is paid, that much money leaves the company and its share price.
  // If there was news on the same day, "left" already includes it.
  const paid = announcedPayments(company).filter((payment) => inside(payment) && !news.some(({ day }) => day === payment.day))

  // Turns the added-up changes back into percentages of the starting price.
  const during = (changes: number[]) => sum(changes.slice(from + 1, to + 1))
  const exact = (prices[to] / prices[from] - 1) * 100
  const added = during(share)
  const asPercent = (change: number) => roundOff(change * (Math.abs(added) < 1e-9 ? 100 : exact / added))

  const total = roundOff(exact)
  const marketPart = asPercent(during(fromMarket))
  const oilPart = asPercent(during(fromOil))
  const newsPart = asPercent(sum(news.map(({ move }) => move)))
  const dividendPart = asPercent(sum(paid.map(({ day, rupees }) => Math.log(1 - rupees / prices[day - 1]))))
  // The biggest news that pushed the same way as all of it together.
  const biggest = [...news].sort((a, b) => (newsPart < 0 ? a.move - b.move : b.move - a.move))[0]
  const parts: Part[] = [
    { cause: 'market', percent: marketPart, note: marketNote(changeIn(market.index, from, to), beta) },
    ...(usesOil ? [{ cause: 'oil' as const, percent: oilPart, note: `A barrel of oil ${describe(changeIn(market.oil, from, to))}.` }] : []),
    { cause: 'news', percent: newsPart, note: biggest ? newsNote(biggest, changeIn(prices, biggest.day - 1, biggest.day)) : 'There was none.' },
    ...(paid.length > 0 ? [{ cause: 'dividend' as const, percent: dividendPart, note: dividendNote(sum(paid.map(({ rupees }) => rupees))) }] : []),
    { cause: 'none', percent: roundOff(total - marketPart - oilPart - newsPart - dividendPart), note: 'Buying and selling with no news behind it.' },
  ]
  const name = shortName(company)
  return { symbol, name, total, parts, meaning: explain(name, total, parts, biggest) }
}

export const BIG_MOVE = 1.5 // percent. Shares move less than this on most ordinary days.

// The day when a story reached the price.
export const reactionDay = (story: Story) => (story.nextDay ? story.day + 1 : story.day)

// How the results that came out on a day look at first sight.
export function judge({ quarters }: Company, forecasts: number[], day: number): 'good' | 'bad' {
  const quarter = day / DAYS_PER_QUARTER
  const { profit } = quarters[quarter]
  const outcome = surprise(profit, forecasts[quarter])
  return outcome === 'beat' || (profit > quarters[quarter - 4].profit && outcome !== 'missed') ? 'good' : 'bad'
}

// The days when news about this company or its business reached the price. "left" is what
// each day's move was without the market and oil.
function newsDays(world: World, position: number, left: number[]): NewsDay[] {
  const company = world.now.companies[position]
  const share = world.market.shares[position]
  return pastNews(world, company.symbol, Infinity).filter(({ about }) => about !== 'market').map((story): NewsDay => {
    const day = reactionDay(story)
    const move = left[day] ?? 0
    return {
      day, headline: story.headline, move,
      result: story.isResult ? judge(company, share.forecasts, story.day) : null,
      reason: story.isResult && Math.abs(move) * 100 >= BIG_MOVE ? explainResult(company, share, story.day, move > 0) : null,
    }
  })
}

// ---------- Words ----------

const changeIn = (values: number[], from: number, to: number) => roundOff((values[to] / values[from] - 1) * 100)

function describe(percent: number): string {
  if (percent === 0) return 'ended where it started'
  return `${percent > 0 ? 'rose' : 'fell'} ${Math.abs(percent).toFixed(1)}%`
}

function marketNote(change: number, beta: number): string {
  const strength = Math.abs(beta - 1) < 0.1 ? 'about as much' : `about ${beta.toFixed(1)} times as much`
  return `The market ${describe(change)}. This share usually moves ${strength}.`
}

// This is the share's whole move on that day, because the news shows the same number.
function newsNote({ headline, move, reason }: NewsDay, change: number): string {
  const note = `Biggest news: “${headline}”. The price ${change === 0 ? 'hardly moved' : describe(change)} that day.`
  // If the whole market hid the move or turned it around, a reason for it would only confuse.
  return reason && change * move > 0 && Math.abs(change) >= 1 ? `${note} ${reason}` : note
}

const dividendNote = (rupees: number) =>
  `${formatRupees(rupees)} a share left the company. Whoever owned the share got it in cash, so it isn’t a loss.`

export const causeNames: Record<Cause, string> = {
  market: 'The whole market', oil: 'The price of oil', news: 'News about its business', dividend: 'Dividends paid out', none: 'No clear reason',
}
// The same causes as the start of a sentence.
const causes: Record<Cause, string> = { ...causeNames, none: 'Buying and selling with no clear reason' }
const lowerFirst = (text: string) => text[0].toLowerCase() + text.slice(1)

const SMALL = 2 // percent. A smaller move than this over a round isn't worth explaining.

function explain(name: string, total: number, parts: Part[], biggest?: NewsDay): string {
  const sorted = [...parts].sort((a, b) => b.percent - a.percent)
  const [up, down] = [sorted[0], sorted.at(-1)!]
  if (Math.abs(total) < SMALL) {
    if (up.percent < SMALL || down.percent > -SMALL) return `${name} ended close to where it started, and nothing moved it much.`
    return `${name} ended close to where it started, but not because nothing happened. ${causes[up.cause]} pushed it up, and ` +
      `${lowerFirst(causes[down.cause])} pulled it down.`
  }

  // The biggest part in the same direction, and the biggest one against it.
  const [main, against] = total > 0 ? [up, down] : [down, up]
  const move = total > 0 ? 'gain' : 'fall'
  const sameWay = sum(parts.map(({ percent }) => (percent * total > 0 ? percent : 0)))
  const most = main.percent / sameWay > 0.5 ? 'Most' : 'The biggest part'
  const sentences = [{
    market: `${most} of this ${move} came from the whole market. Many other shares moved with it, so it says little about ${name} itself.`,
    oil: `${most} of this ${move} came from the price of oil. No company can control that, so it says little about how well ${name} is run.`,
    news: `${most} of this ${move} came from news about its business, so this one really was about ${name}.`,
    dividend: `${most} of this ${move} is dividends. That money wasn’t lost, because it went to whoever owned the share.`,
    none: `${most} of this ${move} has no news behind it. Real shares do this too, so be careful with anyone who is sure they know why.`,
  }[main.cause]]
  if (Math.abs(against.percent) >= SMALL && against.percent * total < 0) {
    sentences.push(`${causes[against.cause]} ${against.cause === 'dividend' ? 'took some of it away' : 'pulled the other way'}.`)
  }
  if (biggest?.result === 'good' && biggest.move < -SMALL / 100) {
    sentences.push('A good profit isn’t always enough to lift a price.')
  }
  if (biggest?.result === 'bad' && biggest.move > SMALL / 100) {
    sentences.push('A poor profit doesn’t always pull a price down.')
  }
  return sentences.join(' ')
}

// ---------- The end of a round ----------

// The shares the player bought in a round, in the order the trading desk lists them.
export const sharesTraded = ({ trades }: Portfolio): string[] =>
  stocks.map(({ symbol }) => symbol).filter((symbol) => trades.some((trade) => trade.symbol === symbol))
