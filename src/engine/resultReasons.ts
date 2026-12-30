// Finds the likely reason why a price rose or fell after results came out.
//
// The headline is only about profit, but people read the whole report. So this looks at
// the other numbers in it, such as new deals or bad loans, and picks the one that usually
// matters most. It only uses published numbers, so it can be wrong, and says "likely".

import { DAYS_PER_QUARTER } from './calendar.ts'
import type { Company, CompanyNews } from './company.ts'
import { surprise } from './companyNews.ts'
import type { Share } from './shareMarket.ts'

// Something in the report that people may have liked or disliked.
interface Fact {
  text: string
  push: number // about how many percent this usually moves the price, up or down
  oldNews?: CompanyNews['type'][] // people already knew, if the company was in the news for this
}

const SMALLEST = 0.5 // percent. A fact that matters less than this isn't worth naming.

// "day" is when the results came out, and "rose" is what the price did next.
export function explainResult(company: Company, { forecasts, news }: Share, day: number, rose: boolean): string {
  const quarter = day / DAYS_PER_QUARTER
  const known = news.filter((item) => item.day > day - DAYS_PER_QUARTER && item.day <= day).map(({ type }) => type)
  const profit = profitFact(company, forecasts[quarter], quarter)
  const facts = [...(profit ? [profit] : []), ...otherFacts(company, quarter)]
    .filter(({ oldNews }) => !oldNews?.some((type) => known.includes(type)))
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

function profitFact({ kind, quarters }: Company, forecast: number, quarter: number): Fact | null {
  const { profit } = quarters[quarter]
  if (forecast <= 0 || surprise(profit, forecast) === 'as expected') return null
  const gap = (profit / forecast - 1) * 100
  return {
    text: profit < 0 ? 'people expected a profit, not a loss' : `profit was ${compare(gap, 'more', 'less')} than people expected`,
    push: gap * profitPush[kind],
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
  const growthFact = (name: string, amountOf: (index: number) => number, push: number, oldNews?: Fact['oldNews']): Fact[] => {
    if (quarter < 5) return []
    const [now, before] = yearly(amountOf)
    return [{ text: `${name} ${describeGrowth(now, before)}`, push: (now - before) * push, oldNews }]
  }

  switch (company.kind) {
    case 'bank': {
      const { quarters } = company
      const badShare = (index: number) => (quarters[index].badLoans / quarters[index].grossLoans) * 100
      const [now, before] = [badShare(quarter), badShare(quarter - 1)]
      return [
        { text: `bad loans ${now > before ? 'rose' : 'fell'} from ${before.toFixed(2)}% to ${now.toFixed(2)}% of all its loans`, push: (now - before) * -2.5 },
        ...growthFact('its loans', (i) => quarters[i].grossLoans, 0.6),
      ]
    }
    case 'it': {
      const { quarters } = company
      const deals = fromUsual((i) => quarters[i].newDeals)
      return [
        { text: `its new deals were worth ${compare(deals, 'more', 'less')} than usual`, push: deals * 0.12, oldNews: ['big deal'] },
        ...growthFact('its sales in dollars', (i) => quarters[i].dollarRevenue, 0.5),
      ]
    }
    case 'group': {
      const { work } = company
      const fuel = fromUsual((i) => work[i].fuelProfit)
      return [
        { text: `its fuel business earned ${compare(fuel, 'more', 'less')} than usual`, push: fuel * 0.06, oldNews: ['refinery repairs'] },
        ...growthFact('what its phones and shops earned', (i) => work[i].phoneProfit + work[i].shopProfit, 0.33, ['phone prices up']),
      ]
    }
    case 'oil':
      return growthFact('the oil and gas it pumped', (i) => company.work[i].pumped, 0.6, ['field trouble'])
    case 'pharma': {
      const { quarters, work } = company
      const [now, before] = [work[quarter].problems, work[quarter - 1].problems]
      return [
        ...growthFact('its sales', (i) => quarters[i].revenue, 0.55, ['new medicine', 'factory problems', 'medicine copied']),
        {
          text: `the problems to fix in its factories ${now > before ? 'rose' : 'fell'} from ${before} to ${now}`,
          push: (now - before) * -0.4, oldNews: ['factory problems'],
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
