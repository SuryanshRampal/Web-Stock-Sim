// The share market during a round. One tick is one trading day.
//
// Nothing is made up here. today.ts already knows every day of every game, so a round only
// remembers which game it is in, the day it started, and how many days have passed.

import { DAYS_PER_QUARTER } from './calendar.ts'
import { dividendsOn, FIRST_START, isResultsEvening, pricesOn } from './today.ts'

export const ROUND_LENGTH = DAYS_PER_QUARTER * 2 // trading days, which is about six months

export interface Market {
  game: number // decides the whole past and future. Keep the future from the player.
  opening: { day: number; prices: Record<string, number> } // the last day before the round
  tick: number // trading days since then
  prices: Record<string, number> // symbol -> the price at the end of today
  dividends: Record<string, number> // symbol -> rupees paid today for each share. Most days it is empty.
}

// Rounds on the website start today. The tests start from the same day every time.
export function createMarket(game: number, start = FIRST_START): Market {
  const prices = pricesOn(game, start)
  return { game, opening: { day: start, prices }, tick: 0, prices, dividends: {} }
}

export const getDay = (market: Market) => market.opening.day + market.tick

export const isRoundOver = (market: Market) => market.tick >= ROUND_LENGTH

// On a results evening the market has shut and the results are out, but prices haven't
// moved yet. Nobody can trade until the next day, when the price already includes the news.
export const isShutForResults = (market: Market) => isResultsEvening(getDay(market)) && !isRoundOver(market)

// Returns a copy one trading day later. Does nothing once the round is over.
export function tickMarket(market: Market): Market {
  if (isRoundOver(market)) return market
  const next = { ...market, tick: market.tick + 1 }
  return { ...next, prices: pricesOn(next.game, getDay(next)), dividends: dividendsOn(next.game, getDay(next)) }
}
