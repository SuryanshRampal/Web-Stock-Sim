// One round of the game: the market and the portfolio together.
// The screens will only need to call the functions in this file.

import {
  changeScenario,
  createMarket,
  isRoundOver,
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
import { describeScenario, type ScenarioName } from './scenarios.ts'

// Practice doesn't offer Realistic, because its point is that you don't know.
export type PracticeScenario = Exclude<ScenarioName, 'Realistic'>

export const practiceScenarios: PracticeScenario[] = [
  'Bull Market',
  'Bear Market',
  'Crash',
  'Sideways',
]
const challengeScenarios: ScenarioName[] = [...practiceScenarios, 'Realistic']

export interface Game {
  mode: 'practice' | 'challenge'
  market: Market
  portfolio: Portfolio
}

export type GameTradeResult = { ok: true; game: Game } | { ok: false; message: string }

// The seed decides every random thing in the round. Use newSeed() for a fresh one.
export function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 32)
}

export function startPractice(scenario: PracticeScenario, seed: number): Game {
  return { mode: 'practice', market: createMarket(scenario, seed), portfolio: createPortfolio() }
}

// Secretly picks one of all five scenarios, each with the same chance.
export function startChallenge(seed: number): Game {
  const random = { randomState: seed }
  const secret = challengeScenarios[randomWhole(random, 0, challengeScenarios.length - 1)]
  const market = createMarket(secret, random.randomState)
  return { mode: 'challenge', market, portfolio: createPortfolio() }
}

export function tickGame(game: Game): Game {
  return { ...game, market: tickMarket(game.market) }
}

export function triggerNews(game: Game): Game {
  return { ...game, market: triggerEvent(game.market) }
}

// Only Practice can switch. A Challenge round stays as it is.
export function switchScenario(game: Game, scenario: PracticeScenario): Game {
  if (game.mode === 'challenge') return game
  return { ...game, market: changeScenario(game.market, scenario) }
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

// The name of the market, or null while a Challenge round is still a secret.
export function getScenarioReveal(game: Game): string | null {
  if (game.mode === 'challenge' && !isRoundOver(game.market)) return null
  return describeScenario(game.market.scenario)
}
