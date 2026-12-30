// The news on the trading desk, and the events and news on a company's page. All of it is
// worked out from what has already happened. Nothing here gives away what is still to come.

import type { MedicineNews, Surprise } from './economy.ts'
import { DAYS_PER_QUARTER } from './calendar.ts'
import type { Company, CompanyNews } from './company.ts'
import { announcedPayments, type Payment } from './dividends.ts'
import { formatRupees } from './format.ts'
import { worldOn } from './today.ts'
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

// A dividend is for the year before the one it is paid in.
const asEvent = ({ day, year, rupees }: Payment): CompanyEvent => ({ day, type: 'dividend', year: year - 1, rupees })

// The next two sets of results and every dividend already announced, soonest first.
export function comingEvents({ now, market }: World, symbol: string): CompanyEvent[] {
  const company = now.companies.find((item) => item.symbol === symbol)!
  const today = market.index.length - 1
  const next = company.quarters.length
  const dividends = announcedPayments(company).filter(({ day }) => day > today).map(asEvent)
  return [...[next, next + 1].flatMap(publishedWith), ...dividends].sort((a, b) => a.day - b.day)
}

// The last eight sets of results and the dividends paid since then, newest first.
export function pastEvents({ now, market }: World, symbol: string): CompanyEvent[] {
  const company = now.companies.find((item) => item.symbol === symbol)!
  const today = market.index.length - 1
  const newest = company.quarters.length - 1
  const oldest = newest - 7
  const dividends = announcedPayments(company)
    .filter(({ day }) => day > oldest * DAYS_PER_QUARTER && day <= today).map(asEvent)
  const results = Array.from({ length: 8 }, (_, i) => newest - i).flatMap(publishedWith)
  return [...results, ...dividends].sort((a, b) => b.day - a.day)
}

// ---------- News ----------

export interface Story {
  day: number
  headline: string
  about: 'company' | 'sector' | 'market'
  name?: string // the symbol or the sector it is about
  isResult?: boolean
  isDividend?: boolean
  nextDay?: boolean // it came out in the evening, so prices reacted on the day after
  // How the share, the sector or the whole market moved because of it, in percent.
  // It is null when prices haven't had time to react yet, and for dividends.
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

const medicineHeadlines: Record<MedicineNews, string> = {
  'tax on medicines': 'The US plans a tax on imported medicines',
  'stricter inspections': 'US inspectors plan more visits to Indian medicine factories',
  'easier approvals': 'The US makes it easier to sell Indian medicines',
}

const companyHeadlines: Record<CompanyNews['type'], (name: string) => string> = {
  'big deal': (name) => `${name} wins a large multi-year deal`,
  'client cut': (name) => `${ownedBy(name)} biggest client cuts back its work`,
  'oil find': (name) => `${name} finds more oil under the sea`,
  'field trouble': (name) => `${name} pumps less oil after trouble at a field`,
  'phone prices up': (name) => `${name} raises its phone prices`,
  'refinery repairs': (name) => `${name} shuts part of its refinery for repairs`,
  'new medicine': (name) => `${name} gets US approval for an important new medicine`,
  'factory problems': (name) => `US inspectors find problems at one of ${ownedBy(name)} factories`,
  'medicine copied': (name) => `Others start selling copies of ${ownedBy(name)} biggest US medicine`,
}

// "HDBC Bank’s", but "Relianz Industries’".
const ownedBy = (name: string) => (name.endsWith('s') ? `${name}’` : `${name}’s`)

// Headlines use a shorter name.
export const shortName = ({ name }: { name: string }) => name.replace(' Svcs', '')

// Whether a profit surprised people. Anything within 2% of the forecast is what they expected.
export function surprise(profit: number, forecast: number): 'beat' | 'missed' | 'as expected' {
  if (profit > forecast * 1.02) return 'beat'
  return profit < forecast * 0.98 ? 'missed' : 'as expected'
}

export const SURPRISES_SHOWN = 6

// How the last few results compared with the forecasts, newest first.
export function recentSurprises({ quarters }: Company, forecasts: number[]) {
  const newest = quarters.length - 1
  return Array.from({ length: SURPRISES_SHOWN }, (_, i) => surprise(quarters[newest - i].profit, forecasts[newest - i]))
}

// Compares a profit with last year and with the forecast, in one sentence.
export function resultsHeadline(name: string, profit: number, yearAgo: number, forecast: number): string {
  const beat = surprise(profit, forecast) === 'beat'
  const missed = surprise(profit, forecast) === 'missed'
  if (profit < 0) return `${name} makes a loss for the quarter`
  const change = Math.round((profit / yearAgo - 1) * 100)
  if (yearAgo <= 0) return `${name} is back in profit`
  const forecastPart = beat ? 'beats forecasts' : missed ? 'misses forecasts' : ''
  if (change === 0) return `${ownedBy(name)} profit stays flat${forecastPart ? ` and ${forecastPart}` : ', as expected'}`
  const rose = change > 0
  const start = `${ownedBy(name)} profit ${rose ? 'rises' : 'falls'} ${Math.abs(change)}%`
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
      about: 'market', nextDay: true, reaction: changeOver(index, day, day + 1),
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
  const { symbol, quarters } = now.companies[position]
  const name = shortName(now.companies[position])
  const { prices, forecasts, news } = market.shares[position]
  const stories: Story[] = news.map(({ day, type }) => ({
    day, about: 'company', name: symbol, headline: companyHeadlines[type](name), reaction: changeOver(prices, day - 1, day),
  }))
  for (let quarter = 4; quarter < quarters.length; quarter++) {
    const day = quarter * DAYS_PER_QUARTER
    stories.push({
      day, about: 'company', name: symbol, isResult: true, nextDay: true, reaction: changeOver(prices, day, day + 1),
      headline: resultsHeadline(name, quarters[quarter].profit, quarters[quarter - 4].profit, forecasts[quarter]),
    })
  }
  return stories
}

// Every dividend paid so far.
function dividendNews({ now, market }: World): Story[] {
  return now.companies.flatMap((company) => announcedPayments(company)
    .filter(({ day }) => day < market.index.length)
    .map(({ day, rupees }): Story => ({
      day, about: 'company', name: company.symbol, isDividend: true, reaction: null,
      headline: `${shortName(company)} pays a dividend of ${formatRupees(rupees)} a share`,
    })))
}

// News about US rules, which matters to every medicine company.
function medicineNews({ now, market }: World): Story[] {
  const shares = market.shares.filter((_, i) => now.companies[i].kind === 'pharma')
  return market.medicineNews.map(({ day, news }) => ({
    day, headline: medicineHeadlines[news], about: 'sector', name: 'Pharma',
    reaction: shares.reduce((total, { prices }) => total + changeOver(prices, day - 1, day)!, 0) / shares.length,
  }))
}

// The newest day first. On the same day, the story that moved prices most comes first.
const newestFirst = (stories: Story[]) =>
  stories.sort((a, b) => b.day - a.day || Math.abs(b.reaction ?? 0) - Math.abs(a.reaction ?? 0))

// Everything in the news up to a day.
export function allNews(game: number, day: number): Story[] {
  const world = worldOn(game, day)
  return newestFirst([
    ...marketNews(world),
    ...world.now.companies.flatMap((_, i) => companyNews(world, i)),
    ...dividendNews(world),
    ...medicineNews(world),
  ])
}

// The news that matters to one company: its own, its sector's and the whole market's. Its
// dividends are in its list of events instead.
export function pastNews(world: World, symbol: string, count: number): Story[] {
  const position = world.now.companies.findIndex((company) => company.symbol === symbol)
  const sector = world.now.companies[position].kind === 'pharma' ? medicineNews(world) : []
  return newestFirst([...marketNews(world), ...companyNews(world, position), ...sector]).slice(0, count)
}
