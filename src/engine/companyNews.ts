// The events and news on a company's page, worked out from what has already been
// published. Nothing here gives away what is still to come.

import type { Surprise } from './economy.ts'
import { DAYS_PER_QUARTER } from './shareMarket.ts'
import type { World } from './world.ts'

// ---------- Events ----------

export type CompanyEvent =
  | { day: number; type: 'results'; quarter: number }
  | { day: number; type: 'annual report'; year: number }
  | { day: number; type: 'dividend'; year: number; rupees: number }

// A quarter's results come out on its last day. So does the annual report, in the last quarter.
function publishedWith(quarter: number): CompanyEvent[] {
  const day = quarter * DAYS_PER_QUARTER
  const results: CompanyEvent = { day, type: 'results', quarter }
  return quarter % 4 === 3 ? [{ day, type: 'annual report', year: Math.floor(quarter / 4) }, results] : [results]
}

// The next two sets of results, soonest first.
export function comingEvents({ now }: World): CompanyEvent[] {
  const next = now.banks[0].quarters.length
  return [next, next + 1].flatMap(publishedWith)
}

// The last eight quarters, newest first.
export function pastEvents({ now }: World, symbol: string): CompanyEvent[] {
  const bank = now.banks.find((item) => item.symbol === symbol)!
  const newest = bank.quarters.length - 1
  return Array.from({ length: 8 }, (_, i) => newest - i).flatMap((quarter) => {
    const events = publishedWith(quarter)
    // Dividends are paid in the second quarter, for the year before.
    const year = Math.floor(quarter / 4)
    if (quarter % 4 === 1 && bank.dividends[year] > 0) {
      events.push({ day: quarter * DAYS_PER_QUARTER, type: 'dividend', year: year - 1, rupees: bank.dividends[year] })
    }
    return events
  })
}

// ---------- News ----------

export interface Story {
  day: number
  headline: string
  about: 'company' | 'market'
  reaction: number | null // how the price or the market moved afterwards, in percent
}

const surpriseHeadlines: Record<Surprise, string> = {
  'oil spike': 'Oil prices jump',
  'oil slump': 'Oil prices tumble',
  'world slowdown': 'The world economy slows down sharply',
  'spending boom': 'Shoppers across India are spending more',
  'poor monsoon': 'A weak monsoon pushes up food prices',
  'good monsoon': 'Good rains bring food prices down',
}

// Compares a profit with last year and with the forecast, in one sentence.
export function resultsHeadline(name: string, profit: number, yearAgo: number, forecast: number): string {
  const beat = profit > forecast * 1.02
  const missed = profit < forecast * 0.98
  if (profit < 0) return `${name} makes a loss for the quarter`
  const change = Math.round((profit / yearAgo - 1) * 100)
  if (yearAgo <= 0) return `${name} is back in profit`
  const forecastPart = beat ? 'beats forecasts' : missed ? 'misses forecasts' : ''
  if (change === 0) return `${name}’s profit stays flat${forecastPart ? ` and ${forecastPart}` : ', as expected'}`
  const rose = change > 0
  const start = `${name}’s profit ${rose ? 'rises' : 'falls'} ${Math.abs(change)}%`
  if (!forecastPart) return `${start}, as expected`
  // "Rises but misses", or "rises and beats".
  return `${start} ${rose === beat ? 'and' : 'but'} ${forecastPart}`
}

// Newest first.
export function pastNews({ now, market }: World, symbol: string, count: number): Story[] {
  const position = now.banks.findIndex((bank) => bank.symbol === symbol)
  const bank = now.banks[position]
  const share = market.shares[position]
  const change = (values: number[], from: number, to: number) => {
    const end = Math.min(to, values.length - 1)
    return end > from ? (values[end] / values[from] - 1) * 100 : null
  }

  const stories: Story[] = market.surprises.map(({ day, surprise }) => ({
    day, headline: surpriseHeadlines[surprise], about: 'market', reaction: change(market.index, day - 1, day + 4),
  }))
  for (let quarter = 4; quarter < bank.quarters.length; quarter++) {
    const day = quarter * DAYS_PER_QUARTER
    const rate = now.economy.quarters[quarter].interestRate
    const rateBefore = now.economy.quarters[quarter - 1].interestRate
    if (rate !== rateBefore) {
      stories.push({
        day, headline: `The Reserve Bank ${rate > rateBefore ? 'raises' : 'cuts'} its main rate to ${rate}%`,
        about: 'market', reaction: change(market.index, day, day + 1),
      })
    }
    stories.push({
      day, about: 'company', reaction: change(share.prices, day, day + 1),
      headline: resultsHeadline(bank.name, bank.quarters[quarter].profit, bank.quarters[quarter - 4].profit, share.forecasts[quarter]),
    })
  }
  return stories.sort((a, b) => b.day - a.day).slice(0, count)
}
