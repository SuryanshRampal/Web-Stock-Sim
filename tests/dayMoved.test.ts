// Checks what the company page says about each day with news.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stocks } from '../src/data/stocks.ts'
import { daysWithNews, explainDay } from '../src/engine/dayMoved.ts'
import { FIRST_GAME, FIRST_START, worldOn } from '../src/engine/today.ts'

const games = [FIRST_GAME, 1001, 1002, 1003, 1004]

test('every day with news is complete, and its parts add up to the real move', () => {
  for (const game of games) {
    const world = worldOn(game, FIRST_START + 100)
    for (const { symbol } of stocks) {
      const { prices } = world.market.shares.find((share) => share.symbol === symbol)!
      const days = daysWithNews(world, symbol)
      assert.ok(days.length > 10, `${game} ${symbol} has only ${days.length} days`)
      for (const day of days) {
        const { headlines, total, parts, meaning } = explainDay(world, symbol, day)
        const where = `${game} ${symbol} day ${day}`
        assert.ok(headlines.length > 0, where)
        assert.ok(Math.abs(total - (prices[day] / prices[day - 1] - 1) * 100) < 0.051, where)
        assert.ok(Math.abs(parts.reduce((sum, { percent }) => sum + percent, 0) - total) < 0.001, where)
        assert.doesNotMatch([...headlines, meaning].join(' '), /NaN|undefined|null|Infinity/, where)
      }
    }
  }
})

test('results that came out this evening wait until the price has reacted', () => {
  const evening = worldOn(FIRST_GAME, FIRST_START) // a results evening
  const nextDay = worldOn(FIRST_GAME, FIRST_START + 1)
  for (const { symbol } of stocks) {
    assert.ok(daysWithNews(evening, symbol).every((day) => day <= FIRST_START))
    assert.equal(daysWithNews(nextDay, symbol).at(-1), FIRST_START + 1)
    assert.match(explainDay(nextDay, symbol, FIRST_START + 1).headlines[0], /profit|loss/)
  }
})
