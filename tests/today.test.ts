// Checks that the trading desk and the company pages share one price and one date.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stocks } from '../src/data/stocks.ts'
import { dateOfDay } from '../src/engine/calendar.ts'
import { newSeed, startChallenge, startPractice } from '../src/engine/game.ts'
import { shareRatios } from '../src/engine/shareRatios.ts'
import { closesUpTo, FIRST_START, isWeekend, lastClosedDay, openingOn, worldOn } from '../src/engine/today.ts'

const isoDate = (day: number) => dateOfDay(day).toISOString().slice(0, 10)
// A time in India, which is five and a half hours ahead of UTC. Noon unless told otherwise.
// The months are counted from 0 here, so 11 is December.
const india = (year: number, month: number, date: number, hour = 12, minute = 0) =>
  new Date(Date.UTC(year, month, date, hour - 5, minute - 30))
const on = (...time: Parameters<typeof india>) => lastClosedDay(india(...time))

test('the history ends on the last trading day before today', () => {
  assert.equal(isoDate(on(2026, 11, 13)), '2026-12-11') // a Sunday, so the close is Friday's
  assert.equal(isoDate(on(2027, 0, 1)), '2026-12-31')
  for (let i = 0; i < 400; i++) {
    const now = india(2026, 5, 1 + i)
    const day = lastClosedDay(now)
    const today = Date.UTC(2026, 5, 1 + i)
    assert.ok(dateOfDay(day).getTime() < today)
    assert.ok(today - dateOfDay(day).getTime() <= 6 * 24 * 60 * 60 * 1000, `stale on ${now}`)
  }
})

test('a trading day counts as closed from 3:30 in the afternoon', () => {
  assert.equal(isoDate(on(2026, 11, 14, 15, 29)), '2026-12-11')
  assert.equal(isoDate(on(2026, 11, 14, 15, 30)), '2026-12-14')
  assert.equal(isoDate(on(2026, 11, 15, 1)), '2026-12-14') // after midnight in India, still Monday in UTC
})

test('it knows when it is the weekend in India', () => {
  assert.equal(isWeekend(india(2026, 11, 13)), true)
  assert.equal(isWeekend(india(2026, 11, 14, 0, 5)), false) // still Sunday in UTC
  assert.equal(isWeekend(india(2026, 11, 11, 23)), false)
  assert.equal(isWeekend(india(2026, 11, 12, 1)), true)
})

test('a computer with its clock set to the past still works', () => {
  assert.equal(on(2020, 0, 1), FIRST_START)
})

test('the newest results are the last ones published before today', () => {
  // In December 2026, the quarter to September is the newest. That is 14 quarters of results.
  assert.equal(worldOn(on(2026, 11, 13)).now.banks[0].quarters.length, 14)
  // The quarter to December is published on its last day.
  assert.equal(worldOn(on(2026, 11, 31)).now.banks[0].quarters.length, 14)
  assert.equal(worldOn(on(2027, 0, 1)).now.banks[0].quarters.length, 15)
})

test('a round opens at the price where the company page ends', () => {
  const day = on(2026, 11, 13)
  for (const game of [startPractice('Crash', newSeed(), openingOn(day)), startChallenge(newSeed(), openingOn(day))]) {
    for (const share of worldOn(day).market.shares) {
      assert.equal(game.market.prices[share.symbol], share.prices.at(-1))
    }
  }
})

test('a later date adds to the history without changing it', () => {
  const early = worldOn(on(2026, 11, 13)).market.shares[0].prices
  const late = worldOn(on(2027, 5, 1)).market.shares[0].prices
  assert.ok(late.length > early.length)
  assert.deepEqual(late.slice(0, early.length), early)
})

test('the ratios follow the price on the desk', () => {
  const world = worldOn(on(2026, 11, 13))
  const close = world.market.shares[0].prices.at(-1)!
  const calm = shareRatios(world, 'HDBCBANK')
  const crashed = shareRatios(world, 'HDBCBANK', close / 2)
  assert.ok(Math.abs(crashed.change + 50) < 1e-9)
  assert.ok(Math.abs(crashed.priceToEarnings! * 2 - calm.priceToEarnings!) < 1e-9)
  assert.equal(crashed.low, Math.min(calm.low, close / 2))
  assert.equal(crashed.beta, calm.beta) // one wild moment shouldn't rewrite a year of history
})

test('every company has a believable history that ends at the opening price', () => {
  const day = on(2026, 11, 13)
  const closes = closesUpTo(day)
  const { prices } = openingOn(day)
  for (const { symbol, price } of stocks) {
    const history = closes[symbol]
    assert.equal(history.length, day + 1)
    assert.equal(history.at(-1), prices[symbol])
    if (price !== null) assert.ok(Math.abs(history[FIRST_START] - price) < 1e-6)
    for (let i = 1; i < history.length; i++) {
      assert.ok(Math.abs(history[i] / history[i - 1] - 1) < 0.35, `${symbol}, day ${i}`)
    }
    assert.ok(Math.max(...history) / Math.min(...history) < 6, symbol)
  }
})

test('a later date never rewrites any company’s past', () => {
  const early = structuredClone(closesUpTo(on(2026, 11, 13)))
  const late = closesUpTo(on(2027, 5, 1))
  for (const { symbol } of stocks) {
    late[symbol].slice(0, early[symbol].length).forEach((price, i) => {
      assert.ok(Math.abs(price - early[symbol][i]) < 1e-6, `${symbol}, day ${i}`)
    })
  }
})
