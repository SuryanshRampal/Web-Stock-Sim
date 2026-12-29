// The practice run: a few days of a real market with money that doesn't count. It always
// uses the same game and the same days, so everybody practises on the same prices.

import { DAYS_PER_QUARTER } from './calendar.ts'
import { startGame, type Game } from './game.ts'
import { getBiggestFall } from './report.ts'

// In this game, four companies rise and four fall, and the whole market hardly moves.
export const PRACTICE_GAME = 5877
export const DAYS_BEFORE_RESULTS = 5
const RESULTS_DAY = 13 * DAYS_PER_QUARTER // 30 September 2026
export const PRACTICE_SPEND = 100000 // rupees, which is a tenth of the money

export const startPractice = (): Game => startGame(PRACTICE_GAME, RESULTS_DAY - DAYS_BEFORE_RESULTS)

// How many shares to suggest, so that every company costs about the same to try.
export const practiceQuantity = (price: number) => Math.max(1, Math.round(PRACTICE_SPEND / price))

export type PracticeStep = 'choose' | 'chart' | 'buy' | 'clock' | 'running' | 'news' | 'open' | 'sell' | 'outcome'

// What the player should do now. It follows from what they have done so far, so the notes
// can never get out of step with the game.
export function practiceStep(game: Game, done: { chosen: boolean; chartRead: boolean; newsRead: boolean }, clockRunning: boolean): PracticeStep {
  const { tick } = game.market
  if (!done.chosen) return 'choose'
  if (!done.chartRead) return 'chart'
  if (game.portfolio.trades.length === 0) return 'buy'
  if (tick === 0) return clockRunning ? 'running' : 'clock'
  if (tick < DAYS_BEFORE_RESULTS) return 'running'
  if (tick > DAYS_BEFORE_RESULTS) return game.portfolio.trades.some((order) => order.type === 'sell') ? 'outcome' : 'sell'
  return done.newsRead ? 'open' : 'news'
}

// The worst drop from a high point to a later low point in a list of prices, in percent.
export const worstFall = (prices: number[]) => getBiggestFall(prices.map((price) => (price / prices[0] - 1) * 100))
