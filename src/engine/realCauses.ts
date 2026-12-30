// The real reasons why a share moved during a round, for the report card.
//
// The simulator writes down what moved every price, every day. See "causes" in
// shareMarket.ts. This file adds them up and puts them into words. Only show it once the
// round is over, because it gives away things that nobody could know at the time.

import { DAYS_PER_QUARTER, dateOfDay } from './calendar.ts'
import { pastNews, shortName, type Story } from './companyNews.ts'
import { announcedPayments } from './dividends.ts'
import { formatRupees } from './format.ts'
import { mainFact } from './resultReasons.ts'
import type { Cause } from './shareMarket.ts'
import { reactionDay } from './whyMoved.ts'
import type { World } from './world.ts'

// The page shows news, results and what the company said about the future as one reason.
export type Reason = 'market' | 'sector' | 'oil' | 'news' | 'early' | 'growth' | 'dividend' | 'mood' | 'small'

export interface ReasonPart {
  reason: Reason
  percent: number // rounded to one decimal, like all the others, so they add up on the page too
  notes: string[]
}

export interface RealMove {
  symbol: string
  name: string
  total: number // percent
  parts: ReasonPart[] // the biggest first
  meaning: string // what to learn from it, in one or two sentences
}

export const reasonNames: Record<Reason, string> = {
  market: 'The whole market', sector: 'Companies like it', oil: 'The price of oil', news: 'News about its business',
  early: 'Guesses before results', growth: 'Steady growth', dividend: 'Dividends', mood: 'Mood about this share', small: 'Smaller things',
}

const TINY = 0.5 // percent. Reasons smaller than this share one line.
const roundOff = (value: number) => Math.round(value * 10) / 10 || 0 // "|| 0" turns -0 into 0
const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const dateOf = (day: number) => shortDate.format(dateOfDay(day))
const lowerFirst = (text: string) => text[0].toLowerCase() + text.slice(1)

// "from" is the last day before the move started, and "to" is the last day of it.
export function explainMove(world: World, symbol: string, from: number, to: number): RealMove {
  const { now, market } = world
  const position = now.companies.findIndex((company) => company.symbol === symbol)
  const company = now.companies[position]
  const share = market.shares[position]
  const { prices, causes } = share
  const name = shortName(company)

  // The causes are logarithms, so this turns them back into percentages of the starting price.
  const exact = (prices[to] / prices[from] - 1) * 100
  const added = Math.log(prices[to] / prices[from])
  const scale = Math.abs(added) < 1e-9 ? 100 : exact / added
  const between = (cause: Cause, start = from, end = to) => (causes[end][cause] - causes[start][cause]) * scale

  // The part each piece of news played, on the day it reached the price.
  const inside = pastNews(world, symbol, Infinity)
    .filter((story) => reactionDay(story) > from && reactionDay(story) <= to)
    .sort((a, b) => a.day - b.day)
  const describeStory = (story: Story) => {
    const day = reactionDay(story)
    const start = `${dateOf(story.day)}: “${story.headline}”.`
    if (!story.isResult) return `${start} ${effect(between('news', day - 1, day))}.`
    const quarter = story.day / DAYS_PER_QUARTER
    const pushed = causes[day].report - causes[day - 1].report
    const fact = mainFact(company, share, quarter, now.economy.quarters[quarter].interestRate, pushed)
    return `${start} ${explainResults(between('report', day - 1, day), between('outlook', day - 1, day), fact)}`
  }

  const total = roundOff(exact)
  const sizes: Record<Exclude<Reason, 'mood' | 'small'>, number> = {
    market: between('market'), sector: between('sector'), oil: between('oil'), early: between('early'), growth: between('growth'),
    news: between('news') + between('report') + between('outlook'), dividend: between('dividend'),
  }
  const paid = announcedPayments(company).filter(({ day }) => day > from && day <= to).reduce((sum, { rupees }) => sum + rupees, 0)
  const marketNews = inside.filter(({ about, day }) => about === 'market' && market.surprises.some((item) => item.day === day))
  const notes: Record<keyof typeof sizes, string[]> = {
    market: [roundOff(sizes.market) === 0 ? 'People feel about the same about shares in general as they did at the start.' : `People became ${feeling(sizes.market)} about shares in general, and that moves almost every share.${biggestOf(marketNews, sizes.market)}`],
    sector: [`People became ${feeling(sizes.sector)} about ${business(company.kind)} in general, not only this one.` +
      biggestOf(inside.filter(({ about }) => about === 'sector'), sizes.sector)],
    oil: [`People now expect oil to cost ${sizes.oil > 0 ? 'more' : 'less'} in the years ahead, so what this company sells is worth ${sizes.oil > 0 ? 'more' : 'less'}.`],
    news: inside.filter(({ about }) => about === 'company').map(describeStory),
    early: [sizes.early > 0
      ? 'Some people expected good results, and bought before they came out.'
      : 'Some people expected weak results, and sold before they came out.'],
    growth: [sizes.growth > 0
      ? 'The company kept earning money, as everyone expected, so each share slowly became worth more.'
      : 'The company was expected to lose money, so each share slowly became worth less.'],
    dividend: [sizes.dividend < 0 && paid > 0
      ? `${formatRupees(paid)} a share was paid out, and the price dropped because of it. Whoever owned the share got it in cash, so it isn’t a loss.`
      : sizes.dividend < 0 ? 'The next dividend looks smaller than the last one.' : 'The next dividend is getting closer, and buyers pay a little extra for that.'],
  }

  const all = (Object.keys(sizes) as (keyof typeof sizes)[]).map((reason): ReasonPart => ({
    reason, percent: roundOff(sizes[reason]), notes: notes[reason],
  }))
  // The mood takes any rounding that is left, so the parts always add up to the total.
  const moodSize = roundOff(total - all.reduce((sum, { percent }) => sum + percent, 0))
  const mood: ReasonPart = {
    reason: 'mood', percent: moodSize,
    notes: [moodSize === 0
      ? 'It ended the same as it started.'
      : `People became ${feeling(moodSize)} about ${name}, without any one event behind it. Real shares do this too.`],
  }

  // The market and the news always keep their own lines. Everyone should look at the market
  // first, and the stories are worth reading even if they cancelled out.
  const always = ['market', 'news']
  const used = all.filter(({ reason, percent }) => percent !== 0 || always.includes(reason))
  const tiny = used.filter(({ reason, percent }) => Math.abs(percent) < TINY && !always.includes(reason))
  const big = tiny.length > 1 ? used.filter((part) => !tiny.includes(part)) : used
  const parts = [...big, mood].sort((a, b) => Math.abs(b.percent) - Math.abs(a.percent))
  if (big !== used) {
    parts.push({
      reason: 'small', percent: roundOff(tiny.reduce((sum, { percent }) => sum + percent, 0)),
      notes: [`${tiny.map(({ reason }, i) => (i === 0 ? reasonNames[reason] : lowerFirst(reasonNames[reason]))).join(', ')}. Each did less than ${TINY}%.`],
    })
  }
  return { symbol, name, total, parts, meaning: explain(name, business(company.kind), total, parts) }
}

// ---------- Words ----------

const feeling = (percent: number) => (percent > 0 ? 'more hopeful' : 'more worried')
const effect = (percent: number) =>
  Math.abs(percent) < 0.05 ? 'This hardly moved the price'
    : percent > 0 ? `This added ${percent.toFixed(1)}% to the price` : `This took ${Math.abs(percent).toFixed(1)}% off the price`

const business = (kind: World['now']['companies'][number]['kind']) =>
  ({ bank: 'banks', it: 'IT companies', group: 'energy companies', oil: 'energy companies', pharma: 'medicine companies' })[kind]

// The biggest story that pushed the same way as everything together.
function biggestOf(stories: Story[], size: number): string {
  const same = stories.filter(({ reaction }) => (reaction ?? 0) * size > 0)
  if (same.length === 0) return ''
  const { headline, day } = same.reduce((a, b) => (Math.abs(b.reaction!) > Math.abs(a.reaction!) ? b : a))
  return ` The biggest news was “${headline}” on ${dateOf(day)}.`
}

// "report" is what the numbers did to the price, and "outlook" is what the company's words did.
function explainResults(report: number, outlook: number, fact: string | null): string {
  const causes = [
    { size: report, why: fact ?? `many small things in the report were ${report > 0 ? 'better than' : 'not quite as good as'} people expected` },
    { size: outlook, why: `the company sounded ${outlook > 0 ? 'confident' : 'careful'} about the months ahead` },
  ].filter(({ size }) => Math.abs(size) >= TINY).sort((a, b) => Math.abs(b.size) - Math.abs(a.size))
  if (causes.length === 0) return 'It held few surprises, so it hardly moved the price.'
  const [main, other] = causes
  if (!other) return `${effect(main.size)}, because ${main.why}.`
  if (main.size * other.size > 0) return `${effect(main.size + other.size)}, because ${main.why}, and ${other.why}.`
  return `${effect(main.size)}, because ${main.why}. But it also ${other.size > 0 ? 'added' : 'took off'} ${Math.abs(other.size).toFixed(1)}%, because ${other.why}.`
}

const SMALL = 2 // percent. A smaller move than this over a round isn't worth explaining.

function explain(name: string, others: string, total: number, parts: ReasonPart[]): string {
  const sorted = parts.filter(({ reason }) => reason !== 'small').sort((a, b) => b.percent - a.percent)
  const [up, down] = [sorted[0], sorted.at(-1)!]
  if (Math.abs(total) < SMALL) {
    if (up.percent < SMALL || down.percent > -SMALL) return `${name} ended close to where it started, and nothing moved it much.`
    return `${name} ended close to where it started, but not because nothing happened. ${reasonNames[up.reason]} pushed it up, and ` +
      `${lowerFirst(reasonNames[down.reason])} pulled it down.`
  }

  // The biggest part in the same direction, and the biggest one against it.
  const [main, against] = total > 0 ? [up, down] : [down, up]
  const sameWay = parts.reduce((sum, { percent }) => sum + (percent * total > 0 ? percent : 0), 0)
  const start = `${main.percent / sameWay > 0.5 ? 'Most' : 'The biggest part'} of this ${total > 0 ? 'gain' : 'fall'}`
  const mood = total > 0 ? 'better' : 'worse'
  const lesson = {
    market: `${start} came from people feeling ${mood} about all shares. Many others moved with it, so it says little about ${name} itself.`,
    sector: `${start} came from people feeling ${mood} about ${others} in general, so it says little about ${name} alone.`,
    oil: `${start} came from the price of oil. No company can control that, so it says little about how well ${name} is run.`,
    news: `${start} came from news about its business, so this one really was about ${name}.`,
    early: `${start} came before the results did, as people guessed what they would show. By the time you read the news, part of it is already in the price.`,
    growth: `${start} is steady growth. ${name} kept earning money, and its owners gained by waiting.`,
    dividend: `${start} is dividends. That money wasn’t lost, because it went to whoever owned the share.`,
    mood: `${start} was a change of mood about ${name}, with no single event behind it. Moods often fade again, so don’t read too much into it.`,
    small: '',
  }[main.reason]
  const pulls = Math.abs(against.percent) >= SMALL && against.percent * total < 0
  return pulls ? `${lesson} ${reasonNames[against.reason]} pulled the other way.` : lesson
}
