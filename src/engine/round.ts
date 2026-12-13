// A game plus what the screen needs to draw it: past prices and any crash.
// This is also exactly what gets saved.

import { stocks } from '../data/stocks.ts'
import { tickGame, type Game } from './game.ts'

export interface Round {
  game: Game
  // Each stock's change since the start, in percent, for every tick so far.
  history: Record<string, number[]>
  crash: { tick: number; percent: number } | null
}

export function beginRound(game: Game): Round {
  const history = Object.fromEntries(stocks.map((stock) => [stock.symbol, [0]]))
  return { game, history, crash: null }
}

export function advanceRound(round: Round): Round {
  const game = tickGame(round.game)
  if (game === round.game) return round // the round is over

  const history: Round['history'] = {}
  let totalMove = 0
  for (const { symbol } of stocks) {
    const price = game.market.prices[symbol]
    history[symbol] = [...round.history[symbol], (price / game.market.opening.prices[symbol] - 1) * 100]
    totalMove += (price / round.game.market.prices[symbol] - 1) * 100
  }

  // Even the worst news is about -10%, so a bigger fall must be a crash.
  const move = totalMove / stocks.length
  const crash = move < -15 ? { tick: game.market.tick, percent: -move } : round.crash
  return { game, history, crash }
}
