// Finds the reason why a price rose or fell after results came out. During a round it is a
// good guess (explainResult), and on the report card it is the real one (mainFact).
//
// The headline is only about profit, but people read the whole report. So this looks at
// the other numbers in it, such as new deals or bad loans, and picks the one that usually
// matters most.

import { DAYS_PER_QUARTER } from './calendar.ts'
import { publishedWorth, type Company, type CompanyNews } from './company.ts'
import { surprise } from './companyNews.ts'
import { keeps } from './energyValue.ts'
import type { Share } from './shareMarket.ts'

// Something in the report that people may have liked or disliked.
interface Fact {
  text: string
  push: number // about how many percent this usually moves the price, up or down
  without: Company // the same company if this number had been normal. Only right for its newest report.
  oldNews?: CompanyNews['type'][] // people already knew, if the company was in the news for this
}

const SMALLEST = 0.5 // percent. A fact that matters less than this isn't worth naming.

// Everything in one report that people didn't know yet.
function factsIn(company: Company, { forecasts, news }: Share, quarter: number): Fact[] {
  const day = quarter * DAYS_PER_QUARTER
  const known = news.filter((item) => item.day > day - DAYS_PER_QUARTER && item.day <= day).map(({ type }) => type)
  const profit = profitFact(company, forecasts[quarter], quarter)
  return [...(profit ? [profit] : []), ...otherFacts(company, quarter)]
    .filter(({ oldNews }) => !oldNews?.some((type) => known.includes(type)))
}

const ENOUGH = 0.4 // a fact has to explain at least this much of the move to be called the reason

// The real reason, for the report card. For each fact it asks the simulator what investors
// would have paid if that number had been normal. "push" is what the whole report did to
// the price, as a logarithm. Returns null if no single number explains enough of it.
export function mainFact(company: Company, share: Share, quarter: number, interestRate: number, push: number): string | null {
  const then = asItWas(company, quarter)
  const worth = publishedWorth(then, interestRate)
  const facts = factsIn(then, share, quarter)
    .map(({ text, without }) => ({ text, share: Math.log(worth / publishedWorth(without, interestRate)) / push }))
    .sort((a, b) => b.share - a.share)
  return facts.length > 0 && facts[0].share >= ENOUGH ? facts[0].text : null
}

// The company on the evening when a quarter's results came out.
function asItWas(company: Company, quarter: number): Company {
  const upTo = <Item>(items: Item[]) => items.slice(0, quarter + 1)
  const then = { ...company, quarters: upTo<unknown>(company.quarters) }
  return {
    ...then, ...('work' in company && { work: upTo<unknown>(company.work) }), ...('copied' in company && { copied: upTo(company.copied) }),
  } as Company
}

// The likely reason, for the company pages. It only uses published numbers, so it can be
// wrong. "day" is when the results came out, and "rose" is what the price did next.
export function explainResult(company: Company, share: Share, day: number, rose: boolean): string {
  const quarter = day / DAYS_PER_QUARTER
  const profit = profitFact(company, share.forecasts[quarter], quarter)
  const facts = factsIn(company, share, quarter)
  const biggest = facts.sort((a, b) => Math.abs(b.push) - Math.abs(a.push))[0]

  const fits = (fact?: Fact | null) => fact && fact.push > 0 === rose
  if (fits(biggest) && Math.abs(biggest.push) >= SMALLEST) return `Likely reason: ${biggest.text}.`
  if (fits(profit)) return `Likely reason: ${profit!.text}.`
  return rose
    ? 'The results don’t show why. People may have feared worse, or felt better about the months ahead.'
    : 'The results don’t show why. People may have hoped for more, or worried about the months ahead.'
}

// How much 1% more profit than expected usually adds to the price, in percent. These, and
// the numbers in otherFacts, were measured over 1,200 simulated games.
const profitPush: Record<Company['kind'], number> = { bank: 0.22, it: 0.08, group: 0.03, oil: 0.02, pharma: 0.05 }

const AFTER_TAX = 0.75 // about how much of a gain or loss is left after tax

// The same company with other numbers in its newest report, or in the work behind it.
const change = (company: Company, report: object, work?: object): Company => ({
  ...company,
  quarters: [...company.quarters.slice(0, -1), { ...company.quarters.at(-1)!, ...report }],
  ...(work && 'work' in company && { work: [...company.work.slice(0, -1), { ...company.work.at(-1)!, ...work }] }),
}) as Company

function profitFact(company: Company, forecast: number, quarter: number): Fact | null {
  const { kind, quarters } = company
  const { profit } = quarters[quarter]
  if (forecast <= 0 || surprise(profit, forecast) === 'as expected') return null
  const gap = (profit / forecast - 1) * 100
  return {
    text: profit < 0 ? 'people expected a profit, not a loss' : `profit was ${compare(gap, 'more', 'less')} than people expected`,
    push: gap * profitPush[kind],
    without: change(company, { profit: forecast }),
  }
}

function otherFacts(company: Company, quarter: number): Fact[] {
  // The change from the same quarter a year before, now and at the last results.
  const yearly = (amountOf: (index: number) => number) =>
    [quarter, quarter - 1].map((index) => (amountOf(index) / amountOf(index - 4) - 1) * 100)
  // The change from the average of the four quarters before.
  const fromUsual = (amountOf: (index: number) => number) => {
    const usual = [1, 2, 3, 4].reduce((total, back) => total + amountOf(quarter - back), 0) / 4
    return (amountOf(quarter) / usual - 1) * 100
  }
  // Growth has to be compared with the last results, which need a year before them too.
  // "without" gets the size it would have had with the same growth as before, where 1 is its real size.
  const growthFact = (
    name: string, amountOf: (index: number) => number, push: number, without: (size: number) => Company, oldNews?: Fact['oldNews'],
  ): Fact[] => {
    if (quarter < 5) return []
    const [now, before] = yearly(amountOf)
    return [{
      text: `${name} ${describeGrowth(now, before)}`, push: (now - before) * push, oldNews,
      without: without((100 + before) / (100 + now)),
    }]
  }

  switch (company.kind) {
    case 'bank': {
      const { quarters } = company
      const badShare = (index: number) => (quarters[index].badLoans / quarters[index].grossLoans) * 100
      const [now, before] = [badShare(quarter), badShare(quarter - 1)]
      const { profit, setAside, badLoans, grossLoans } = quarters[quarter]
      // Bad loans cost profit, because the bank has to set money aside for them.
      const cost = ((now - before) / 100) * grossLoans * (setAside / badLoans) * AFTER_TAX
      return [
        {
          text: `bad loans ${now > before ? 'rose' : 'fell'} from ${before.toFixed(2)}% to ${now.toFixed(2)}% of all its loans`,
          push: (now - before) * -2.5, without: change(company, { profit: profit + cost }),
        },
        ...growthFact('its loans', (i) => quarters[i].grossLoans, 0.6, (size) => change(company, { grossLoans: grossLoans * size })),
      ]
    }
    case 'it': {
      const { quarters } = company
      const deals = fromUsual((i) => quarters[i].newDeals)
      return [
        {
          text: `its new deals were worth ${compare(deals, 'more', 'less')} than usual`, push: deals * 0.12, oldNews: ['big deal'],
          without: change(company, { newDeals: quarters[quarter].newDeals / (1 + deals / 100) }),
        },
        ...growthFact('its sales in dollars', (i) => quarters[i].dollarRevenue, 0.5,
          (size) => change(company, { dollarRevenue: quarters[quarter].dollarRevenue * size })),
      ]
    }
    case 'group': {
      const { work } = company
      const { profit } = company.quarters[quarter]
      const { fuelProfit, phoneProfit, shopProfit, barrels, margin, rupee } = work[quarter]
      const fuel = fromUsual((i) => work[i].fuelProfit)
      const extra = fuelProfit - fuelProfit / (1 + fuel / 100) // crores
      return [
        {
          text: `its fuel business earned ${compare(fuel, 'more', 'less')} than usual`, push: fuel * 0.06, oldNews: ['refinery repairs'],
          without: change(company, { profit: profit - extra * AFTER_TAX }, { margin: margin - (extra * 10000) / (barrels * rupee) }),
        },
        ...growthFact('what its phones and shops earned', (i) => work[i].phoneProfit + work[i].shopProfit, 0.33,
          (size) => change(company, { profit: profit + (phoneProfit + shopProfit) * (size - 1) * AFTER_TAX },
            { phoneProfit: phoneProfit * size, shopProfit: shopProfit * size }), ['phone prices up']),
      ]
    }
    case 'oil': {
      const now = company.work[quarter]
      return growthFact('the oil and gas it pumped', (i) => company.work[i].pumped, 0.6, (size) => {
        const then = { ...now, oil: now.oil * size, gas: now.gas * size, pumped: now.pumped * size }
        const profit = company.quarters[quarter].profit + (keeps(then, now) - keeps(now, now)) * AFTER_TAX
        return change(company, { profit }, then)
      }, ['field trouble'])
    }
    case 'pharma': {
      const { quarters, work } = company
      const [now, before] = [work[quarter].problems, work[quarter - 1].problems]
      return [
        // About 30% of what it sells is left after the costs that come with it.
        ...growthFact('its sales', (i) => quarters[i].revenue, 0.55, (size) => {
          const { revenue } = quarters[quarter]
          return change(company, { revenue: revenue * size }, { earning: work[quarter].earning + revenue * (size - 1) * 0.3 })
        }, ['new medicine', 'factory problems', 'medicine copied']),
        {
          text: `the problems to fix in its factories ${now > before ? 'rose' : 'fell'} from ${before} to ${now}`,
          push: (now - before) * -0.4, oldNews: ['factory problems'], without: change(company, {}, { problems: before }),
        },
      ]
    }
  }
}

// ---------- Words ----------

const compare = (percent: number, more: string, less: string) => `${Math.abs(Math.round(percent))}% ${percent > 0 ? more : less}`

// For example "grew 2.6% in a year, down from 4.1% at the last results".
function describeGrowth(now: number, before: number): string {
  const [size, sizeBefore] = [now, before].map((percent) => `${Math.abs(percent).toFixed(1)}%`)
  const start = `${now < 0 ? 'fell' : 'grew'} ${size} in a year`
  if (now >= 0 && before >= 0) return `${start}, ${now > before ? 'up' : 'down'} from ${sizeBefore} at the last results`
  if (now < 0 && before < 0) return `${start}, after a ${now > before ? 'bigger' : 'smaller'} fall of ${sizeBefore} at the last results`
  return `${start}, after ${before < 0 ? 'falling' : 'growing'} ${sizeBefore} at the last results`
}
