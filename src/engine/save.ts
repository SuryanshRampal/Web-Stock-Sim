// Turns a round into text for saving, and back again.
//
// The same game number always gives the same market, so a save only needs the number, the
// day and the trades. Loading plays the round again from the start. A save that is broken,
// edited or from an older version can't be played again, so it is refused.

import { stocks } from '../data/stocks.ts'
import { getResult, startGame, tickGame, trade, type Game } from './game.ts'
import { ROUND_LENGTH } from './market.ts'
import { FIRST_START, lastClosedDay } from './today.ts'

// Raise this whenever the shape of a save changes.
const VERSION = 4

// The text is scrambled so that a glance at the browser's storage doesn't give away the
// game number. It is not real protection: anyone determined can undo it.
export function encodeGame(game: Game): string {
  const { market, portfolio } = game
  const save = {
    version: VERSION,
    game: market.game,
    start: market.opening.day,
    tick: market.tick,
    trades: portfolio.trades.map(({ tick, type, symbol, quantity }) => ({ tick, type, symbol, quantity })),
    value: getResult(game).totalValue, // to check that loading gives the same result
  }
  return btoa(JSON.stringify(save))
}

// Returns null if there is anything wrong with the save.
export function decodeGame(text: string): Game | null {
  try {
    return playAgain(JSON.parse(atob(text)))
  } catch {
    return null // not even readable
  }
}

const isWhole = (value: unknown, min: number, max: number): value is number =>
  Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max

function playAgain(save: Record<string, unknown>): Game | null {
  const { version, game: number, start, tick, trades, value } = save
  if (version !== VERSION || !isWhole(number, 0, 2 ** 32) || !Array.isArray(trades)) return null
  if (!isWhole(start, FIRST_START, lastClosedDay()) || !isWhole(tick, 0, ROUND_LENGTH)) return null

  let game = startGame(number, start)
  let done = 0
  for (;;) {
    while (done < trades.length && trades[done].tick === game.market.tick) {
      const { type, symbol, quantity } = trades[done]
      if (type !== 'buy' && type !== 'sell') return null
      if (!stocks.some((stock) => stock.symbol === symbol)) return null
      const result = trade(game, type, symbol, quantity)
      if (!result.ok) return null
      game = result.game
      done++
    }
    if (game.market.tick === tick) break
    game = tickGame(game)
  }

  // Every trade must have been used. A different value means that the rules of the market
  // have changed since the round was saved, so its trades no longer make sense.
  const same = typeof value === 'number' && Math.abs(getResult(game).totalValue - value) < 0.01
  return done === trades.length && same ? game : null
}
