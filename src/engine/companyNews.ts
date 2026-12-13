// The news on the trading desk, and the events and news on a company's page. All of it is
// worked out from what has already happened. Nothing here gives away what is still to come.

import type { Surprise } from './economy.ts'
import { stocks } from '../data/stocks.ts'
import type { CompanyNews } from './company.ts'
import { DAYS_PER_QUARTER } from './shareMarket.ts'
import { simpleNews } from './simpleHistory.ts'
import { closesUpTo, worldOn } from './today.ts'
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
  const next = now.companies[0].quarters.length
  return [next, next + 1].flatMap(publishedWith)
}

// The last eight quarters, newest first.
export function pastEvents({ now }: World, symbol: string): CompanyEvent[] {
  const company = now.companies.find((item) => item.symbol === symbol)!
  const newest = company.quarters.length - 1
  return Array.from({ length: 8 }, (_, i) => newest - i).flatMap((quarter) => {
    const events = publishedWith(quarter)
    // Dividends are paid in the second quarter, for the year before.
    const year = Math.floor(quarter / 4)
    if (quarter % 4 === 1 && company.dividends[year] > 0) {
      events.push({ day: quarter * DAYS_PER_QUARTER, type: 'dividend', year: year - 1, rupees: company.dividends[year] })
    }
    return events
  })
}

// ---------- News ----------

export interface Story {
  day: number
  headline: string
  about: 'company' | 'sector' | 'market'
  name?: string // the symbol or the sector it is about
  isResult?: boolean
  // How the share, the sector or the whole market moved because of it, in percent.
  // It is null when prices haven't had time to react yet.
  reaction: number | null
}

const surpriseHeadlines: Record<Surprise, string> = {
  'oil spike': 'Oil prices jump',
  'oil slump': 'Oil prices tumble',
  'world slowdown': 'The world economy slows down sharply',
  'spending boom': 'Shoppers across India are spending more',
  'poor monsoon': 'A weak monsoon pushes up food prices',
  'good monsoon': 'Good rains bring food prices down',
}

const companyHeadlines: Record<CompanyNews['type'], (name: string) => string> = {
  'big deal': (name) => `${name} wins a large multi-year deal`,
  'client cut': (name) => `${name}’s biggest client cuts back its work`,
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

// The change between two days, or null if the first day is still the newest one.
function changeOver(values: number[], from: number, to: number): number | null {
  const end = Math.min(to, values.length - 1)
  return end > from ? (values[end] / values[from] - 1) * 100 : null
}

const BIG_DAY = 2.5 // percent. The whole market moves this much only a few times a year.

// News about the whole market: the economy, the Reserve Bank, and unusually big days.
function marketNews({ now, market }: World): Story[] {
  const { index, surprises } = market
  const stories: Story[] = surprises.map(({ day, surprise }) => ({
    day, headline: surpriseHeadlines[surprise], about: 'market', reaction: changeOver(index, day - 1, day),
  }))
  for (let quarter = 1; quarter < now.economy.quarters.length; quarter++) {
    const day = quarter * DAYS_PER_QUARTER
    const rate = now.economy.quarters[quarter].interestRate
    const before = now.economy.quarters[quarter - 1].interestRate
    if (rate === before) continue
    stories.push({
      day, headline: `The Reserve Bank ${rate > before ? 'raises' : 'cuts'} its main rate to ${rate}%`,
      about: 'market', reaction: changeOver(index, day, day + 1),
    })
  }
  for (let day = 1; day < index.length; day++) {
    const move = changeOver(index, day - 1, day)!
    if (Math.abs(move) < BIG_DAY || surprises.some((item) => item.day === day)) continue
    stories.push({
      day, headline: `Shares ${move > 0 ? 'jump' : 'fall'} ${Math.abs(move).toFixed(1)}% in a day`, about: 'market', reaction: move,
    })
  }
  return stories
}

// A company's results, from the first quarter that has a year before it to compare with,
// and anything else it has been in the news for.
function companyNews({ now, market }: World, position: number): Story[] {
  const { name: fullName, symbol, quarters } = now.companies[position]
  const name = fullName.replace(' Svcs', '') // headlines use the short name
  const { prices, forecasts, news } = market.shares[position]
  const stories: Story[] = news.map(({ day, type }) => ({
    day, about: 'company', name: symbol, headline: companyHeadlines[type](name), reaction: changeOver(prices, day - 1, day),
  }))
  for (let quarter = 4; quarter < quarters.length; quarter++) {
    const day = quarter * DAYS_PER_QUARTER
    stories.push({
      day, about: 'company', name: symbol, isResult: true, reaction: changeOver(prices, day, day + 1),
      headline: resultsHeadline(name, quarters[quarter].profit, quarters[quarter - 4].profit, forecasts[quarter]),
    })
  }
  return stories
}

// News about the companies that don't have accounts yet, and their sectors.
function simpleStories(game: number, day: number): Story[] {
  const closes = closesUpTo(game, day)
  return simpleNews(game, day).map(({ day: date, event }) => {
    const about = stocks.filter((stock) => (event.type === 'company' ? stock.symbol === event.symbol : stock.sector === event.sector))
    const moves = about.map(({ symbol }) => changeOver(closes[symbol], date - 1, date)!)
    return {
      day: date, headline: event.headline, about: event.type,
      name: event.type === 'company' ? event.symbol : event.sector,
      reaction: moves.reduce((total, move) => total + move, 0) / moves.length,
    }
  })
}

// The newest day first. On the same day, the story that moved prices most comes first.
const newestFirst = (stories: Story[]) =>
  stories.sort((a, b) => b.day - a.day || Math.abs(b.reaction ?? 0) - Math.abs(a.reaction ?? 0))

// Everything in the news up to a day.
export function allNews(game: number, day: number): Story[] {
  const world = worldOn(game, day)
  return newestFirst([...marketNews(world), ...world.now.companies.flatMap((_, i) => companyNews(world, i)), ...simpleStories(game, day)])
}

// The news that matters to one company: its own, and the whole market's.
export function pastNews(world: World, symbol: string, count: number): Story[] {
  const position = world.now.companies.findIndex((company) => company.symbol === symbol)
  return newestFirst([...marketNews(world), ...companyNews(world, position)]).slice(0, count)
}
