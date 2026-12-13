// Runs the market: prices, ticks and news. There is no screen code in here.
//
// The market is plain data. Each function takes a market and returns a NEW one,
// leaving the old one alone. React needs this to notice that something changed.

import { events, type NewsEvent } from '../data/events.ts'
import { stocks } from '../data/stocks.ts'
import { nextRandom, randomBetween, randomWhole } from './random.ts'
import { createScenario, nextMarketMove, type Scenario, type ScenarioName } from './scenarios.ts'
import { FIRST_START, openingOn, type Opening } from './today.ts'

export const ROUND_LENGTH = 300

const EVENT_CHANCE = 0.02 // 2% per tick, so about 6 events per round
const MAX_NOISE = 0.2 // each stock's own random move, up to 0.2% either way
const MIN_PRICE = 1

export interface NewsItem {
  tick: number
  headline: string
  impactPercent: number // the screen prints bigger news bigger
}

export interface Market {
  tick: number
  opening: Opening // the day and prices the round started from
  prices: Record<string, number> // symbol -> current price
  scenario: Scenario
  news: NewsItem[] // newest first
  randomState: number
}

// Rounds on the website open today. Without an opening, a round starts from the same day
// every time, which the tests need.
export function createMarket(scenarioName: ScenarioName, seed: number, opening = openingOn(FIRST_START)): Market {
  const random = { randomState: seed }
  const scenario = createScenario(scenarioName, random, ROUND_LENGTH)
  return { tick: 0, opening, prices: { ...opening.prices }, scenario, news: [], randomState: random.randomState }
}

export function isRoundOver(market: Market): boolean {
  return market.tick >= ROUND_LENGTH
}

// Moves the market forward by one tick. Does nothing once the round is over.
export function tickMarket(market: Market): Market {
  if (isRoundOver(market)) return market
  const next = structuredClone(market)
  const ticksAvailable = ROUND_LENGTH - market.tick
  next.tick++

  // One move for the whole market. Each stock follows it by its beta,
  // plus a small random move of its own.
  const marketMove = nextMarketMove(next.scenario, next, ticksAvailable)
  for (const stock of stocks) {
    const noise = randomBetween(next, -MAX_NOISE, MAX_NOISE)
    changePrice(next, stock.symbol, stock.beta * marketMove + noise)
  }

  if (nextRandom(next) < EVENT_CHANCE) addRandomEvent(next)
  return next
}

// Makes a random news event happen now. Does nothing once the round is over.
export function triggerEvent(market: Market): Market {
  if (isRoundOver(market)) return market
  const next = structuredClone(market)
  addRandomEvent(next)
  return next
}

// Switches the scenario mid-round, keeping the prices and the tick count.
// Does nothing once the round is over, so the reveal at the end stays true.
export function changeScenario(market: Market, name: ScenarioName): Market {
  if (isRoundOver(market)) return market
  const next = structuredClone(market)
  next.scenario = createScenario(name, next, ROUND_LENGTH - next.tick)
  return next
}

// Applies one event to the prices. This changes the market it is given, so call
// it only on a fresh copy.
export function applyEvent(market: Market, event: NewsEvent): void {
  for (const stock of stocks) {
    if (event.type === 'company' && stock.symbol === event.symbol) {
      changePrice(market, stock.symbol, event.impactPercent)
    } else if (event.type === 'sector' && stock.sector === event.sector) {
      changePrice(market, stock.symbol, event.impactPercent)
    } else if (event.type === 'market') {
      changePrice(market, stock.symbol, stock.beta * event.impactPercent)
    }
  }
}

function addRandomEvent(market: Market): void {
  const event = events[randomWhole(market, 0, events.length - 1)]
  applyEvent(market, event)
  const { headline, impactPercent } = event
  market.news.unshift({ tick: market.tick, headline, impactPercent })
}

// Moves a price by a percentage. 2 turns Rs 100 into Rs 102.
function changePrice(market: Market, symbol: string, percent: number): void {
  const price = market.prices[symbol]
  market.prices[symbol] = Math.max(price + (price * percent) / 100, MIN_PRICE)
}
