// Checks saving and loading. Run with: npm test

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startGame, tickGame, trade, type Game } from '../src/engine/game.ts'
import { ROUND_LENGTH } from '../src/engine/market.ts'
import { decodeGame, encodeGame } from '../src/engine/save.ts'
import { FIRST_START } from '../src/engine/today.ts'

function playTo(game: Game, tick: number): Game {
  while (game.market.tick < tick) game = tickGame(game)
  return game
}

function mustTrade(game: Game, type: 'buy' | 'sell', symbol: string, quantity: number): Game {
  const result = trade(game, type, symbol, quantity)
  assert.ok(result.ok)
  return result.game
}

// A round with a few trades in it, some of them on the same day.
function busyRound(number: number): Game {
  let game = mustTrade(startGame(number, FIRST_START + 5), 'buy', 'CYPLA', 100)
  game = mustTrade(playTo(game, 10), 'buy', 'HDBCBANK', 50)
  game = mustTrade(game, 'sell', 'CYPLA', 40)
  return playTo(game, 40)
}

test('a loaded round is identical, and carries on exactly as it would have', () => {
  for (let number = 0; number < 25; number++) {
    const game = playTo(busyRound(number), 40 + number * 3)
    const loaded = decodeGame(encodeGame(game))
    assert.deepEqual(loaded, game)
    assert.deepEqual(playTo(loaded!, ROUND_LENGTH), playTo(game, ROUND_LENGTH))
  }
})

test('a round that has not begun can be saved too', () => {
  const game = startGame(12, FIRST_START + 5)
  assert.deepEqual(decodeGame(encodeGame(game)), game)
})

test('a broken save is refused', () => {
  const good = encodeGame(busyRound(1))
  assert.ok(decodeGame(good))

  assert.equal(decodeGame(''), null)
  assert.equal(decodeGame('not a save'), null)
  assert.equal(decodeGame(good.slice(0, -40)), null)
  assert.equal(decodeGame(btoa('null')), null)

  // Each of these changes one thing that should never be wrong.
  // "any" lets the test break the data on purpose.
  const damage: ((save: any) => void)[] = [
    (save) => (save.version = 3),
    (save) => (save.tick = ROUND_LENGTH + 1),
    (save) => (save.tick = 5), // before some of the trades
    (save) => (save.tick = 39), // the value no longer matches
    (save) => (save.start = FIRST_START - 1),
    (save) => (save.start = 1000000), // in the future
    (save) => (save.start += 1),
    (save) => (save.game = 2), // another market
    (save) => (save.game = 'one'),
    (save) => (save.value += 500),
    (save) => delete save.value,
    (save) => delete save.trades,
    (save) => (save.trades[0].type = 'gift'),
    (save) => (save.trades[0].symbol = 'FAKE'),
    (save) => (save.trades[0].quantity = 1.5),
    (save) => (save.trades[0].quantity = 100000), // more than the cash can buy
    (save) => save.trades.reverse(),
  ]
  damage.forEach((change, i) => {
    const save = JSON.parse(atob(good))
    change(save)
    assert.equal(decodeGame(btoa(JSON.stringify(save))), null, `damage ${i} should be refused`)
  })
})
