// Splits a share's move over some days into its causes: the whole market, the price of oil,
// news about the company, its dividends, and whatever is left. The parts always add up to
// the real move.
//
// The company pages use it during a round, so it only uses what a player could work out from
// published prices and news. It is a good guess, just like it would be in real life. The
// report card shows the real causes instead. See realCauses.ts.

import { stocks } from '../data/stocks.ts'
import { DAYS_PER_QUARTER } from './calendar.ts'
import type { Company } from './company.ts'
import { pastNews, surprise, type Story } from './companyNews.ts'
import { announcedPayments } from './dividends.ts'
import type { Portfolio } from './portfolio.ts'
import { measureBeta } from './shareMarket.ts'
import type { World } from './world.ts'

export type Cause = 'market' | 'oil' | 'news' | 'dividend' | 'none'

export interface Part {
  cause: Cause
  percent: number // rounded to one decimal, like all the others, so they add up on the page too
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const roundOff = (value: number) => Math.round(value * 10) / 10 || 0 // "|| 0" turns -0 into 0

// Every daily change, so that change[5] is what happened on day 5. Changes measured like
// this (as logarithms) can be added up, which ordinary percentages can't.
const dailyChanges = (values: number[]) => values.map((value, day) => (day === 0 ? 0 : Math.log(value / values[day - 1])))

// "from" is the last day before the move started, and "to" is the last day of it.
export function whyItMoved(world: World, symbol: string, from: number, to: number): { total: number; parts: Part[] } {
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
  // The days when news about this company or its business reached the price.
  const news = pastNews(world, symbol, Infinity)
    .filter(({ about }) => about !== 'market').map((story) => ({ day: reactionDay(story) })).filter(inside)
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
  const newsPart = asPercent(sum([...new Set(news.map(({ day }) => day))].map((day) => left[day])))
  const dividendPart = asPercent(sum(paid.map(({ day, rupees }) => Math.log(1 - rupees / prices[day - 1]))))
  const parts: Part[] = [
    { cause: 'market', percent: marketPart },
    ...(usesOil ? [{ cause: 'oil' as const, percent: oilPart }] : []),
    { cause: 'news', percent: newsPart },
    ...(paid.length > 0 ? [{ cause: 'dividend' as const, percent: dividendPart }] : []),
    { cause: 'none', percent: roundOff(total - marketPart - oilPart - newsPart - dividendPart) },
  ]
  return { total, parts }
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

export const causeNames: Record<Cause, string> = {
  market: 'The whole market', oil: 'The price of oil', news: 'News about its business', dividend: 'Dividends paid out', none: 'No clear reason',
}

// ---------- The end of a round ----------

// The shares the player bought in a round, in the order the trading desk lists them.
export const sharesTraded = ({ trades }: Portfolio): string[] =>
  stocks.map(({ symbol }) => symbol).filter((symbol) => trades.some((trade) => trade.symbol === symbol))
