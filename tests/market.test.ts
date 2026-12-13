// Checks how a round moves through the market, and the everyday news. Run with: npm test

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { events } from '../src/data/events.ts'
import { stocks } from '../src/data/stocks.ts'
import { createMarket, getDay, isRoundOver, isShutForResults, ROUND_LENGTH, tickMarket, type Market } from '../src/engine/market.ts'
import { simpleNews } from '../src/engine/simpleHistory.ts'
import { closesUpTo, FIRST_START, worldOn } from '../src/engine/today.ts'

function playRound(market: Market): Market {
  while (!isRoundOver(market)) market = tickMarket(market)
  return market
}

test('every news event has a real target, and company news stays mild', () => {
  const withAccounts = stocks.filter((stock) => stock.price === null).map((stock) => stock.symbol)
  for (const event of events) {
    if (event.type === 'sector') {
      assert.ok(stocks.some((stock) => stock.sector === event.sector))
      continue
    }
    assert.ok(stocks.some((stock) => stock.symbol === event.symbol))
    assert.ok(!withAccounts.includes(event.symbol), 'its news comes from its accounts')
    assert.ok(Math.abs(event.impactPercent) <= 4)
  }
})

test('the same game always gives the same round, and another game a different one', () => {
  assert.deepEqual(playRound(createMarket(7)), playRound(createMarket(7)))
  assert.notDeepEqual(playRound(createMarket(7)).prices, playRound(createMarket(8)).prices)
})

test('a tick is one trading day, and leaves the old market unchanged', () => {
  const market = createMarket(1, FIRST_START + 20)
  const before = structuredClone(market)
  const next = tickMarket(market)
  assert.deepEqual(market, before)
  assert.equal(getDay(next), FIRST_START + 21)
  for (const { symbol } of stocks) assert.equal(next.prices[symbol], closesUpTo(1, FIRST_START + 21)[symbol].at(-1))
})

test('a round stops after six months', () => {
  const finished = playRound(createMarket(3))
  assert.equal(finished.tick, ROUND_LENGTH)
  assert.equal(tickMarket(finished), finished)
})

test('both sets of results come out during a round, and the market shuts for each', () => {
  // Wherever in a quarter the round starts.
  for (const daysIn of [1, 20, 49, 61]) {
    let market = createMarket(5, FIRST_START + daysIn)
    const before = worldOn(5, getDay(market)).now.companies[0].quarters.length
    let evenings = 0
    while (!isRoundOver(market)) {
      market = tickMarket(market)
      if (isShutForResults(market)) evenings++
      const published = worldOn(5, getDay(market)).now.companies[0].quarters.length
      assert.equal(published, before + evenings) // out on the evening itself, and never earlier
    }
    assert.equal(evenings, 2)
  }
})

test('looking at days out of order gives the same prices', () => {
  const late = structuredClone(closesUpTo(21, FIRST_START + 100))
  const early = structuredClone(closesUpTo(21, FIRST_START + 30))
  closesUpTo(22, FIRST_START + 10) // another game in between
  assert.deepEqual(closesUpTo(21, FIRST_START + 100), late)
  for (const { symbol } of stocks) {
    early[symbol].forEach((price, i) => assert.ok(Math.abs(price - late[symbol][i]) < 1e-6))
  }
})

test('everyday news moves the share it is about, and later days never change it', () => {
  let ups = 0
  let total = 0
  for (let game = 0; game < 60; game++) {
    const day = FIRST_START + ROUND_LENGTH
    const closes = closesUpTo(game, day)
    const { index } = worldOn(game, day).market
    const news = simpleNews(game, day)
    assert.deepEqual(simpleNews(game, day - 100), news.filter((story) => story.day <= day - 100))
    for (const { day: date, event } of news) {
      if (event.type !== 'company') continue
      const own = closes[event.symbol][date] / closes[event.symbol][date - 1] - index[date] / index[date - 1]
      total++
      if (own > 0 === event.impactPercent > 0) ups++
    }
  }
  // Ordinary ups and downs can hide a mild story, but not often.
  assert.ok(total > 200 && ups / total > 0.9, `${ups} of ${total}`)
})
