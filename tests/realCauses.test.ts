// Checks the reasons on the report card against what the simulator wrote down.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stocks } from '../src/data/stocks.ts'
import { ROUND_LENGTH } from '../src/engine/market.ts'
import { explainMove } from '../src/engine/realCauses.ts'
import { FIRST_GAME, FIRST_START, worldOn } from '../src/engine/today.ts'

const games = [FIRST_GAME, ...Array.from({ length: 24 }, (_, i) => 1001 + i)]
const starts = [FIRST_START, FIRST_START + 37] // on a results evening, and in the middle of a quarter
const rounds = games.flatMap((game) => starts.map((from) => ({ game, from, to: from + ROUND_LENGTH })))

test('the causes written down explain every price completely', () => {
  for (const { symbol, prices, causes } of worldOn(FIRST_GAME, FIRST_START + ROUND_LENGTH).market.shares) {
    assert.equal(causes.length, prices.length)
    for (const [day, price] of prices.entries()) {
      const added = Object.values(causes[day]).reduce((total, cause) => total + cause, 0)
      assert.ok(Math.abs(added - Math.log(price / prices[0])) < 1e-9, `${symbol} on day ${day}`)
    }
  }
})

test('the parts add up to the real move, and every sentence is complete', () => {
  for (const { game, from, to } of rounds) {
    const world = worldOn(game, to)
    for (const { symbol } of stocks) {
      const where = `${game} ${symbol} from ${from}`
      const { prices } = world.market.shares.find((share) => share.symbol === symbol)!
      const { total, parts, meaning } = explainMove(world, symbol, from, to)
      assert.ok(Math.abs(total - (prices[to] / prices[from] - 1) * 100) < 0.051, where)
      assert.ok(Math.abs(parts.reduce((sum, { percent }) => sum + percent, 0) - total) < 0.001, where)
      assert.ok(parts.some(({ reason }) => reason === 'mood'), where) // the guide points at it
      assert.equal(new Set(parts.map(({ reason }) => reason)).size, parts.length, where)
      const text = [meaning, ...parts.flatMap(({ notes }) => notes)].join(' ')
      assert.doesNotMatch(text, /NaN|undefined|null|Infinity|₹-|-\d/, `${where}: ${text}`)
    }
  }
})

test('every result in a round has a reason', () => {
  for (const { game, from, to } of rounds) {
    for (const { symbol } of stocks) {
      const news = explainMove(worldOn(game, to), symbol, from, to).parts.find(({ reason }) => reason === 'news')!
      const results = news.notes.filter((note) => /profit|loss for the quarter/.test(note.split('”')[0]))
      assert.equal(results.length, 2, `${game} ${symbol}`)
      for (const note of results) assert.match(note, /because|few surprises/)
    }
  }
})
