// Checks saving and loading. Run with: npm test

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startChallenge, startPractice, trade, type Game } from '../src/engine/game.ts'
import { ROUND_LENGTH } from '../src/engine/market.ts'
import { advanceRound, beginRound, type Round } from '../src/engine/round.ts'
import { decodeRound, encodeRound } from '../src/engine/save.ts'

function playTo(round: Round, tick: number): Round {
  while (round.game.market.tick < tick) round = advanceRound(round)
  return round
}

function withShares(game: Game): Game {
  const result = trade(game, 'buy', 'CYPLA', 100)
  assert.ok(result.ok)
  return result.game
}

test('a loaded round is identical, and carries on exactly as it would have', () => {
  // Enough seeds to cover all five secret markets, at different moments.
  for (let seed = 0; seed < 60; seed++) {
    const game = seed % 2 ? startChallenge(seed) : startPractice('Crash', seed)
    const round = playTo(beginRound(withShares(game)), (seed * 7) % ROUND_LENGTH)
    const loaded = decodeRound(encodeRound(round))
    assert.deepEqual(loaded, round)
    assert.deepEqual(playTo(loaded!, ROUND_LENGTH), playTo(round, ROUND_LENGTH))
  }
})

test('the saved text does not show the secret market', () => {
  for (let seed = 0; seed < 20; seed++) {
    const text = encodeRound(playTo(beginRound(startChallenge(seed)), 50))
    assert.doesNotMatch(text, /Bull|Bear|Sideways|Crash|Realistic/)
  }
})

test('a broken save is refused', () => {
  const good = playTo(beginRound(withShares(startPractice('Bull Market', 1))), 40)
  assert.ok(decodeRound(encodeRound(good)))

  assert.equal(decodeRound(''), null)
  assert.equal(decodeRound('not a save'), null)
  assert.equal(decodeRound(encodeRound(good).slice(0, -40)), null)
  assert.equal(decodeRound(btoa('null')), null)

  // Each of these changes one thing that should never be wrong.
  // "any" lets the test break the data on purpose.
  const damage: ((round: any) => void)[] = [
    (round) => (round.game.market.tick = 301),
    (round) => (round.game.market.tick = 39), // no longer matches the history
    (round) => (round.game.market.prices.TRCS = 0),
    (round) => delete round.game.market.prices.TRCS,
    (round) => (round.game.market.scenario.name = 'Moon'),
    (round) => (round.game.mode = 'challenge'), // but it lists practice markets
    (round) => (round.game.portfolio.cash = -1),
    (round) => (round.game.portfolio.cash = 'lots'),
    (round) => (round.game.portfolio.holdings.CYPLA.quantity = 1.5),
    (round) => (round.game.portfolio.holdings.FAKE = { quantity: 1, averagePrice: 1 }),
    (round) => (round.game.portfolio.trades[0].type = 'gift'),
    (round) => (round.game.record.you[3] = null),
    (round) => delete round.history.ONGS,
    (round) => delete round.game,
  ]
  damage.forEach((change, i) => {
    const round = structuredClone(good)
    change(round)
    assert.equal(decodeRound(encodeRound(round)), null, `damage ${i} should be refused`)
  })
})

test('a save from another version or with other starting prices is refused', () => {
  const save = JSON.parse(decodeURIComponent(atob(encodeRound(beginRound(startPractice('Crash', 1))))))
  const encode = (value: unknown) => btoa(encodeURIComponent(JSON.stringify(value)))
  assert.ok(decodeRound(encode(save)))
  assert.equal(decodeRound(encode({ ...save, version: 99 })), null)
  const changed = structuredClone(save)
  changed.round.game.market.opening.prices.HDBCBANK += 1
  assert.equal(decodeRound(encode(changed)), null)
  const fromTheFuture = structuredClone(save)
  fromTheFuture.round.game.market.opening.day = 1000000
  assert.equal(decodeRound(encode(fromTheFuture)), null)
})
