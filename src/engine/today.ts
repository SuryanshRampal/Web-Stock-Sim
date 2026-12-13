// Joins the trading desk to the companies' price histories, so that both always show
// the same price.
//
// A company's history runs up to the last trading day before today. A round then
// opens at that price, and everything after it happens in the round.

import { stocks } from '../data/stocks.ts'
import { dateOfDay } from './calendar.ts'
import { DAYS_PER_QUARTER } from './shareMarket.ts'
import { simpleHistory } from './simpleHistory.ts'
import { createWorld, HISTORY, isResultsDay, nextDay, openResults, type World } from './world.ts'

const GAME_NUMBER = 11 // which simulated history everyone gets, until a new round can choose its own

// Days are counted from 30 June 2023. Every history reaches at least this one: 31 March 2026.
export const FIRST_START = (HISTORY - 1) * DAYS_PER_QUARTER

// Where a round begins: the last day of the history, and every share's price on it.
export interface Opening {
  day: number
  prices: Record<string, number>
}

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

// The companies and their history, as they stood at the end of a day.
let newest: { day: number; world: World } | null = null // saves working out the same day again
export function worldOn(day: number): World {
  if (newest?.day === day) return newest.world
  let world = createWorld(GAME_NUMBER)
  while (world.market.index.length - 1 < day) world = nextDay(world)
  if (isResultsDay(world)) world = openResults(world)
  newest = { day, world }
  return world
}

// Every company's closing price on each day, up to the one given.
let newestCloses: { day: number; closes: Record<string, number[]> } | null = null
export function closesUpTo(day: number): Record<string, number[]> {
  if (newestCloses?.day === day) return newestCloses.closes
  const { shares, index } = worldOn(day).market
  const closes = Object.fromEntries(stocks.map((stock) => {
    const { symbol, price } = stock
    // The banks have a history of their own, shaped by their accounts.
    if (price === null) return [symbol, shares.find((share) => share.symbol === symbol)!.prices]
    return [symbol, simpleHistory(stock, index, FIRST_START, price)]
  }))
  newestCloses = { day, closes }
  return closes
}

// A round opens where every company's history ends.
export function openingOn(day: number): Opening {
  const closes = closesUpTo(day)
  return { day, prices: Object.fromEntries(stocks.map(({ symbol }) => [symbol, closes[symbol].at(-1)!])) }
}

// How much the whole market moved on a day, in percent.
export function marketMoveOn(day: number): number {
  const { index } = worldOn(day).market
  return (index[day] / index[day - 1] - 1) * 100
}
