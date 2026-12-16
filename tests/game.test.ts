// Checks trading and rounds. Run with: npm test

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stocks } from '../src/data/stocks.ts'
import { formatPercent, formatRupees } from '../src/engine/format.ts'
import { getResult, startGame, tickGame, trade, type Game } from '../src/engine/game.ts'
import { isRoundOver, isShutForResults, ROUND_LENGTH } from '../src/engine/market.ts'
import {
  createPortfolio,
  getHoldingProfit,
  getTotalValue,
  placeOrder,
  type Order,
  type Portfolio,
} from '../src/engine/portfolio.ts'
import { getReport } from '../src/engine/report.ts'
import { FIRST_START, worldOn } from '../src/engine/today.ts'

const MIDDLE = FIRST_START + 20 // a start that isn't a results evening

function order(type: 'buy' | 'sell', quantity: number, price: number): Order {
  return { tick: 0, type, symbol: 'TRCS', quantity, price }
}

// Places an order that should work, and returns the new portfolio.
function mustTrade(portfolio: Portfolio, newOrder: Order): Portfolio {
  const result = placeOrder(portfolio, newOrder)
  assert.ok(result.ok)
  return result.portfolio
}

// Places an order that should fail, and checks the message and that nothing changed.
function mustFail(portfolio: Portfolio, newOrder: Order, message: string) {
  const before = structuredClone(portfolio)
  assert.deepEqual(placeOrder(portfolio, newOrder), { ok: false, message })
  assert.deepEqual(portfolio, before)
}

function playRound(game: Game): Game {
  while (!isRoundOver(game.market)) game = tickGame(game)
  return game
}

test('buying takes the cost and a 0.1% fee from cash', () => {
  const portfolio = mustTrade(createPortfolio(), order('buy', 10, 3000))
  assert.equal(portfolio.cash, 1000000 - 30000 - 30)
  assert.deepEqual(portfolio.holdings.TRCS, { quantity: 10, averagePrice: 3000 })
  assert.equal(portfolio.trades[0].fee, 30)
})

test('buying more blends the average price, and selling keeps it', () => {
  let portfolio = mustTrade(createPortfolio(), order('buy', 10, 100))
  portfolio = mustTrade(portfolio, order('buy', 10, 120))
  assert.deepEqual(portfolio.holdings.TRCS, { quantity: 20, averagePrice: 110 })
  assert.equal(getHoldingProfit(portfolio.holdings.TRCS, 115), 100)

  portfolio = mustTrade(portfolio, order('sell', 5, 200))
  assert.deepEqual(portfolio.holdings.TRCS, { quantity: 15, averagePrice: 110 })

  portfolio = mustTrade(portfolio, order('sell', 15, 200))
  assert.deepEqual(portfolio.holdings, {})
  assert.equal(portfolio.trades.length, 4)
})

test('buying then selling at the same price loses only the two fees', () => {
  let portfolio = mustTrade(createPortfolio(), order('buy', 100, 1000))
  portfolio = mustTrade(portfolio, order('sell', 100, 1000))
  assert.equal(getTotalValue(portfolio, {}), 1000000 - 200)
})

test('spending exactly all the cash is allowed, and a rupee less is refused', () => {
  const exact = { ...createPortfolio(), cash: 100100 } // 100 shares at 1000, plus a 100 fee
  assert.equal(mustTrade(exact, order('buy', 100, 1000)).cash, 0)
  mustFail(
    { ...exact, cash: 100099 },
    order('buy', 100, 1000),
    'Not enough cash. You need ₹1,00,100.00 but have ₹1,00,099.00.',
  )
})

test('bad orders are refused and change nothing', () => {
  const portfolio = mustTrade(createPortfolio(), order('buy', 5, 100))
  mustFail(portfolio, order('buy', 0, 100), 'Quantity must be more than zero.')
  mustFail(portfolio, order('sell', -3, 100), 'Quantity must be more than zero.')
  mustFail(portfolio, order('buy', 1.5, 100), 'Please enter a valid whole number.')
  mustFail(portfolio, order('buy', NaN, 100), 'Please enter a valid whole number.')
  mustFail(portfolio, order('sell', 6, 100), 'You only own 5 TRCS share(s).')
  mustFail(createPortfolio(), order('sell', 1, 100), "You don't own any TRCS shares.")
})

test('a trade uses the current price, and is blocked when the round is over', () => {
  let game = tickGame(startGame(9, MIDDLE))
  const price = game.market.prices.CYPLA
  const result = trade(game, 'buy', 'CYPLA', 10)
  assert.ok(result.ok)
  game = result.game
  assert.equal(game.portfolio.trades[0].price, price)
  assert.equal(game.portfolio.trades[0].tick, 1)

  assert.deepEqual(trade(game, 'buy', '', 1), { ok: false, message: 'Please select a stock first.' })
  assert.deepEqual(trade(playRound(game), 'sell', 'CYPLA', 10), {
    ok: false,
    message: 'The round is over. Start a new one to play again.',
  })
})

test('nobody can trade on new results before the price has reacted', () => {
  let game = startGame(4, MIDDLE)
  while (!isShutForResults(game.market)) game = tickGame(game)
  const { quarters } = worldOn(4, game.market.opening.day + game.market.tick).now.companies[0]
  assert.equal(quarters.length, worldOn(4, MIDDLE).now.companies[0].quarters.length + 1) // the results are out
  assert.equal(trade(game, 'buy', 'HDBCBANK', 1).ok, false)
  assert.equal(trade(tickGame(game), 'buy', 'HDBCBANK', 1).ok, true)
})

test('the result adds up: doing nothing returns 0%, and fees count as a loss', () => {
  const idle = getResult(playRound(startGame(1)))
  assert.deepEqual(idle, { totalValue: 1000000, profit: 0, returnPercent: 0, feesPaid: 0 })

  const start = startGame(1, MIDDLE)
  const bought = trade(start, 'buy', 'ONGS', 400)
  assert.ok(bought.ok)
  const fee = (start.market.prices.ONGS * 400) / 1000
  assert.ok(Math.abs(getResult(bought.game).profit + fee) < 1e-6)
  assert.ok(Math.abs(getResult(bought.game).feesPaid - fee) < 1e-6)
})

// Spends a share of the starting cash equally on every stock.
function buyEverything(game: Game, share: number): Game {
  for (const stock of stocks) {
    const quantity = Math.floor((1000000 * share) / stocks.length / game.market.opening.prices[stock.symbol])
    const result = trade(game, 'buy', stock.symbol, quantity)
    assert.ok(result.ok)
    game = result.game
  }
  return game
}

test('the record matches the final result, and buying everything tracks buy and hold', () => {
  const game = playRound(buyEverything(startGame(3, MIDDLE), 0.99))
  const report = getReport(game)
  assert.equal(game.record.you.length, ROUND_LENGTH + 1)
  assert.ok(Math.abs(report.yourReturn - getResult(game).returnPercent) < 1e-9)
  assert.ok(Math.abs(report.yourReturn - report.holdReturn) < 2)
  assert.equal(report.investedTicks, ROUND_LENGTH)
})

test('a round with too little invested is not graded', () => {
  const idle = getReport(playRound(startGame(2)))
  assert.equal(idle.verdict, 'not graded')
  assert.equal(idle.investedTicks, 0)
  assert.equal(getReport(playRound(buyEverything(startGame(2, MIDDLE), 0.3))).verdict, 'not graded')
})

// Makes a finished-looking round with chosen results, to test the grading alone.
function grade(you: number[], hold: number[], investedTicks = 62) {
  return getReport({ ...startGame(1), record: { you, hold, holdDividends: 0, investedTicks } }).verdict
}

test('a round has two goals: a better return, and a smaller fall on the way', () => {
  assert.equal(grade([0, -4, 12], [0, -9, 10]), 'met')
  assert.equal(grade([0, -12, 12], [0, -9, 10]), 'half met') // a better return, but a bumpier ride
  assert.equal(grade([0, -4, 8], [0, -9, 10]), 'half met') // calmer, but it earned less
  assert.equal(grade([0, -12, 8], [0, -9, 10]), 'missed')
  assert.equal(grade([0, -5], [0, -20]), 'met') // losing less counts as doing better
  assert.equal(grade([0, -4, 12], [0, -9, 10], 61), 'not graded')
})

test('numbers use Indian grouping and never show -0.00', () => {
  assert.equal(formatRupees(1000000), '₹10,00,000.00')
  assert.equal(formatRupees(-0.001), '₹0.00')
  assert.equal(formatRupees(-1500), '-₹1,500.00')
  assert.equal(formatPercent(-12.345), '-12.35%')
})
