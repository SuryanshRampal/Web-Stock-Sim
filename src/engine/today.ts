// Looks up any day of any game. The trading desk and the company pages both use this, so
// they always show the same prices, reports and news.
//
// A game's history runs up to the last trading day before today. A round starts there,
// and then lives through the days that come after it.

import { stocks } from '../data/stocks.ts'
import { dateOfDay } from './calendar.ts'
import { DAYS_PER_QUARTER } from './shareMarket.ts'
import { simpleHistory } from './simpleHistory.ts'
import { createWorld, HISTORY, isResultsDay, nextDay, openResults, type World } from './world.ts'

// The game a new visitor starts with. It is ordinary on purpose: every share's year is well
// inside what real ones have had. Every round after that gets a new game of its own.
export const FIRST_GAME = 338

// Days are counted from 30 June 2023. Every history reaches at least this one: 31 March 2026.
export const FIRST_START = (HISTORY - 1) * DAYS_PER_QUARTER

const MINUTE = 60 * 1000
const INDIA = 330 * MINUTE // India's clock is five and a half hours ahead of UTC
const CLOSING_BELL = (15 * 60 + 30) * MINUTE // 3:30 pm, when Indian share markets close

// The newest trading day that is already over, wherever in the world the player is.
// In the evening, today's close counts.
export function lastClosedDay(now = new Date()): number {
  const timeInIndia = now.getTime() + INDIA
  let day = FIRST_START
  while (dateOfDay(day + 1).getTime() + CLOSING_BELL <= timeInIndia) day++
  return day
}

// Saturday or Sunday in India.
export function isWeekend(now = new Date()): boolean {
  const weekday = new Date(now.getTime() + INDIA).getUTCDay()
  return weekday === 0 || weekday === 6
}

// Everything in one game, as it stood at the end of a day. A game number always gives the
// same past and the same future. If results came out that evening, they are included.
let newest: { game: number; day: number; world: World } | null = null // saves starting again from day 0
export function worldOn(game: number, day: number): World {
  if (newest?.game === game && newest.day === day) return newest.world
  let world = newest?.game === game && newest.day < day ? newest.world : createWorld(game)
  while (world.market.index.length - 1 < day) world = nextDay(world)
  if (isResultsDay(world)) world = openResults(world)
  newest = { game, day, world }
  return world
}

// Do results come out on the evening of this day?
export const isResultsEvening = (day: number) => day % DAYS_PER_QUARTER === 0

// Every company's closing price on each day, up to the one given.
let newestCloses: { game: number; day: number; closes: Record<string, number[]> } | null = null
export function closesUpTo(game: number, day: number): Record<string, number[]> {
  if (newestCloses?.game === game && newestCloses.day === day) return newestCloses.closes
  const { shares, index } = worldOn(game, day).market
  const closes = Object.fromEntries(stocks.map((stock) => {
    const { symbol, price } = stock
    // Companies with accounts have a history of their own.
    if (price === null) return [symbol, shares.find((share) => share.symbol === symbol)!.prices]
    return [symbol, simpleHistory(stock, game, index, FIRST_START, price)]
  }))
  newestCloses = { game, day, closes }
  return closes
}

// Every company's price at the end of a day.
export function pricesOn(game: number, day: number): Record<string, number> {
  const closes = closesUpTo(game, day)
  return Object.fromEntries(stocks.map(({ symbol }) => [symbol, closes[symbol][day]]))
}
