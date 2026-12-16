// Checks that the trading desk and the company pages share one price and one date.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stocks } from '../src/data/stocks.ts'
import { dateOfDay } from '../src/engine/calendar.ts'
import { startGame } from '../src/engine/game.ts'
import { shareRatios } from '../src/engine/shareRatios.ts'
import { closesUpTo, FIRST_GAME, FIRST_START, isWeekend, lastClosedDay, pricesOn, worldOn } from '../src/engine/today.ts'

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
  assert.equal(worldOn(FIRST_GAME, on(2026, 11, 13)).now.companies[0].quarters.length, 14)
  // The quarter to December is published on its last day.
  assert.equal(worldOn(FIRST_GAME, on(2026, 11, 31)).now.companies[0].quarters.length, 14)
  assert.equal(worldOn(FIRST_GAME, on(2027, 0, 1)).now.companies[0].quarters.length, 15)
})

test('a round opens at the price where the company page ends', () => {
  const day = on(2026, 11, 13)
  for (const number of [FIRST_GAME, 1, 2]) {
    const game = startGame(number, day)
    for (const share of worldOn(number, day).market.shares) {
      assert.equal(game.market.prices[share.symbol], share.prices.at(-1))
      assert.equal(shareRatios(worldOn(number, day), share.symbol).price, share.prices.at(-1))
    }
  }
})

test('a later date adds to the history without changing it', () => {
  const early = worldOn(FIRST_GAME, on(2026, 11, 13)).market.shares[0].prices
  const late = worldOn(FIRST_GAME, on(2027, 5, 1)).market.shares[0].prices
  assert.ok(late.length > early.length)
  assert.deepEqual(late.slice(0, early.length), early)
})

test('every share has a believable history that ends at the opening price', () => {
  const day = on(2026, 11, 13)
  const closes = closesUpTo(FIRST_GAME, day)
  const prices = pricesOn(FIRST_GAME, day)
  for (const { symbol } of stocks) {
    const history = closes[symbol]
    assert.equal(history.length, day + 1)
    assert.equal(history.at(-1), prices[symbol])
    for (let i = 1; i < history.length; i++) {
      assert.ok(Math.abs(history[i] / history[i - 1] - 1) < 0.35, `${symbol}, day ${i}`)
    }
    assert.ok(Math.max(...history) / Math.min(...history) < 6, symbol)
  }
})

test('a later date never rewrites any company’s past', () => {
  const early = structuredClone(closesUpTo(FIRST_GAME, on(2026, 11, 13)))
  const late = closesUpTo(FIRST_GAME, on(2027, 5, 1))
  for (const { symbol } of stocks) {
    late[symbol].slice(0, early[symbol].length).forEach((price, i) => {
      assert.ok(Math.abs(price - early[symbol][i]) < 1e-6, `${symbol}, day ${i}`)
    })
  }
})

test('a new visitor gets an ordinary game, not a freak one', () => {
  const closes = closesUpTo(FIRST_GAME, on(2026, 11, 13))
  const years = ['HDBCBANK', 'ICIDIBANK', 'TRCS', 'INFX', 'RELIANZ', 'ONGS', 'SUNOPHARMA', 'CYPLA'].map((symbol) => {
    const history = closes[symbol]
    const biggestDay = Math.max(...history.slice(1).map((price, i) => Math.abs(price / history[i] - 1)))
    assert.ok(biggestDay < 0.1, `${symbol} moved ${(biggestDay * 100).toFixed(1)}% in a day`)
    return (history.at(-1)! / history.at(-249)! - 1) * 100
  })
  // Nine in ten real years were between these two.
  for (const year of years) assert.ok(year > -20 && year < 58, `${year}`)
  assert.ok(Math.abs(years[0] - years[1]) < 43) // the two banks
  assert.ok(Math.abs(years[2] - years[3]) < 40) // the two IT companies
  assert.ok(Math.abs(years[4] - years[5]) < 45) // the two energy companies
  assert.ok(Math.abs(years[6] - years[7]) < 41) // the two medicine companies
})
