// One round of the game: the market and the portfolio together.
// The screens will only need to call the functions in this file.

import {
  changeScenario,
  createMarket,
  isRoundOver,
  ROUND_LENGTH,
  tickMarket,
  triggerEvent,
  type Market,
} from './market.ts'
import {
  createPortfolio,
  getFeesPaid,
  getTotalValue,
  placeOrder,
  STARTING_CASH,
  type Portfolio,
} from './portfolio.ts'
import { randomWhole } from './random.ts'
import type { ScenarioName } from './scenarios.ts'
import type { Opening } from './today.ts'
import { stocks } from '../data/stocks.ts'

// Practice doesn't offer Realistic, because its point is that you don't know.
export type PracticeScenario = Exclude<ScenarioName, 'Realistic'>

export const practiceScenarios: PracticeScenario[] = [
  'Bull Market',
  'Bear Market',
  'Crash',
  'Sideways',
]
const challengeScenarios: ScenarioName[] = [...practiceScenarios, 'Realistic']

// To be graded, at least half of the money must be in shares for half the round.
// Otherwise someone who never trades would pass the Bear and Crash goals.
export const INVESTED_SHARE = 0.5
export const INVESTED_TICKS = ROUND_LENGTH / 2

// What happened on every tick so far, for the report card.
export interface GameRecord {
  you: number[] // the user's return in percent, starting with 0
  hold: number[] // the same for buy and hold
  investedTicks: number // ticks with at least half of the money in shares
}

export interface Game {
  mode: 'practice' | 'challenge'
  market: Market
  portfolio: Portfolio
  practiceMarkets: ScenarioName[] // the markets picked in Practice, in order
  record: GameRecord
}

export type GameTradeResult = { ok: true; game: Game } | { ok: false; message: string }

// The seed decides every random thing in the round. Use newSeed() for a fresh one.
export function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 32)
}

export function startPractice(scenario: PracticeScenario, seed: number, opening?: Opening): Game {
  return createGame('practice', createMarket(scenario, seed, opening), [scenario])
}

// Secretly picks one of all five scenarios, each with the same chance.
export function startChallenge(seed: number, opening?: Opening): Game {
  const random = { randomState: seed }
  const secret = challengeScenarios[randomWhole(random, 0, challengeScenarios.length - 1)]
  return createGame('challenge', createMarket(secret, random.randomState, opening), [])
}

function createGame(
  mode: Game['mode'],
  market: Market,
  practiceMarkets: ScenarioName[],
): Game {
  const record = { you: [0], hold: [0], investedTicks: 0 }
  return { mode, market, portfolio: createPortfolio(), practiceMarkets, record }
}

export function tickGame(game: Game): Game {
  const market = tickMarket(game.market)
  if (market === game.market) return game // the round is over

  const { portfolio, record } = game
  const total = getTotalValue(portfolio, market.prices)
  const inShares = (total - portfolio.cash) / total
  return {
    ...game,
    market,
    record: {
      you: [...record.you, (total / STARTING_CASH - 1) * 100],
      hold: [...record.hold, getHoldReturn(market)],
      investedTicks: record.investedTicks + (inShares >= INVESTED_SHARE ? 1 : 0),
    },
  }
}

// Buy and hold: the same cash split equally across every stock at the start and
// never traded. Its return is the average change of all the stocks.
function getHoldReturn(market: Market): number {
  let total = 0
  for (const { symbol } of stocks) total += market.prices[symbol] / market.opening.prices[symbol] - 1
  return (total / stocks.length) * 100
}

export function triggerNews(game: Game): Game {
  return { ...game, market: triggerEvent(game.market) }
}

// Only Practice can switch. A Challenge round stays as it is.
export function switchScenario(game: Game, scenario: PracticeScenario): Game {
  if (game.mode === 'challenge' || isRoundOver(game.market)) return game
  // Before the first tick nothing has happened yet, so this just replaces the choice.
  const past = game.market.tick === 0 ? [] : game.practiceMarkets
  const practiceMarkets = past.at(-1) === scenario ? past : [...past, scenario]
  return { ...game, market: changeScenario(game.market, scenario), practiceMarkets }
}

// Buys or sells at the current price.
export function trade(
  game: Game,
  type: 'buy' | 'sell',
  symbol: string,
  quantity: number,
): GameTradeResult {
  const { market, portfolio } = game
  if (isRoundOver(market)) {
    return { ok: false, message: 'The round is over. Click New Round to play again.' }
  }
  const price = market.prices[symbol]
  if (price === undefined) return { ok: false, message: 'Please select a stock first.' }

  const result = placeOrder(portfolio, { tick: market.tick, type, symbol, quantity, price })
  if (!result.ok) return result
  return { ok: true, game: { ...game, portfolio: result.portfolio } }
}

// How the user is doing. Fees are already taken out of the profit.
export function getResult(game: Game) {
  const totalValue = getTotalValue(game.portfolio, game.market.prices)
  const profit = totalValue - STARTING_CASH
  return {
    totalValue,
    profit,
    returnPercent: (profit / STARTING_CASH) * 100,
    feesPaid: getFeesPaid(game.portfolio),
  }
}

// Every market this round went through, in order. It is null while a Challenge
// round is still a secret.
export function getMarkets(game: Game): ScenarioName[] | null {
  if (game.mode === 'practice') return game.practiceMarkets
  if (!isRoundOver(game.market)) return null
  const { scenario } = game.market
  return scenario.name === 'Realistic' ? scenario.history : [scenario.name]
}
