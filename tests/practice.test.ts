// Checks the practice run that first-time visitors play.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stocks } from '../src/data/stocks.ts'
import { getResult, tickGame, trade, type Game } from '../src/engine/game.ts'
import { isShutForResults } from '../src/engine/market.ts'
import { STARTING_CASH } from '../src/engine/portfolio.ts'
import { DAYS_BEFORE_RESULTS, practiceQuantity, practiceStep, startPractice, worstFall } from '../src/engine/practice.ts'

const buy = (game: Game, symbol: string) => {
  const result = trade(game, 'buy', symbol, practiceQuantity(game.market.prices[symbol]))
  assert.ok(result.ok)
  return result.game
}
const nothing = { chosen: false, chartRead: false, newsRead: false }

test('the steps follow what the player does', () => {
  let game = startPractice()
  assert.equal(practiceStep(game, nothing, false), 'choose')
  assert.equal(practiceStep(game, { ...nothing, chosen: true }, false), 'chart')
  const read = { ...nothing, chosen: true, chartRead: true }
  assert.equal(practiceStep(game, read, false), 'buy')
  game = buy(game, stocks[0].symbol)
  assert.equal(practiceStep(game, read, false), 'clock')
  assert.equal(practiceStep(game, read, true), 'running')
  for (let day = 1; day < DAYS_BEFORE_RESULTS; day++) {
    game = tickGame(game)
    assert.equal(practiceStep(game, read, true), 'running')
  }
  game = tickGame(game)
  assert.ok(isShutForResults(game.market)) // this is what stops the clock
  assert.equal(practiceStep(game, read, false), 'news')
  assert.equal(practiceStep(game, { ...read, newsRead: true }, false), 'open')
  game = tickGame(game)
  assert.equal(practiceStep(game, { ...read, newsRead: true }, false), 'sell')
  const sold = trade(game, 'sell', stocks[0].symbol, 1)
  assert.ok(sold.ok)
  assert.equal(practiceStep(sold.game, { ...read, newsRead: true }, false), 'outcome')
})

test('every company costs about a tenth of the money, and gives a clear but mild result', () => {
  const start = startPractice()
  let up = 0
  for (const { symbol } of stocks) {
    let game = buy(start, symbol)
    const spent = STARTING_CASH - game.portfolio.cash
    assert.ok(spent > STARTING_CASH * 0.09 && spent < STARTING_CASH * 0.11, `${symbol} cost ${spent}`)
    for (let day = 0; day <= DAYS_BEFORE_RESULTS; day++) game = tickGame(game)
    const move = (game.market.prices[symbol] / start.market.prices[symbol] - 1) * 100
    assert.ok(Math.abs(move) > 1 && Math.abs(move) < 10, `${symbol} moved ${move}%`)
    const sold = trade(game, 'sell', symbol, game.portfolio.holdings[symbol].quantity)
    assert.ok(sold.ok)
    // The note says "made" or "lost" next to "rose" or "fell", so they must agree.
    assert.equal(getResult(sold.game).profit > 0, move > 0, symbol)
    if (move > 0) up++
  }
  assert.equal(up, 4) // half rise and half fall, so nobody learns that buying always works
})

test('the worst fall is measured from a high point to a later low one', () => {
  assert.equal(worstFall([100, 200, 150, 180, 100, 300]), 50)
  assert.equal(worstFall([100, 110, 120]), 0)
})
