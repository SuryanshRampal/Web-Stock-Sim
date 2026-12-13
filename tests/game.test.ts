// Checks trading and rounds. Run with: npm test

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stocks } from '../src/data/stocks.ts'
import { formatPercent, formatRupees } from '../src/engine/format.ts'
import {
  getMarkets,
  getResult,
  startChallenge,
  startPractice,
  switchScenario,
  tickGame,
  trade,
  type Game,
  type PracticeScenario,
} from '../src/engine/game.ts'
import { isRoundOver } from '../src/engine/market.ts'
import {
  createPortfolio,
  getHoldingProfit,
  getTotalValue,
  placeOrder,
  type Order,
  type Portfolio,
} from '../src/engine/portfolio.ts'
import { getGoal, getReport } from '../src/engine/report.ts'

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
  let game = tickGame(startPractice('Bull Market', 9))
  const price = game.market.prices.CYPLA
  const result = trade(game, 'buy', 'CYPLA', 10)
  assert.ok(result.ok)
  game = result.game
  assert.equal(game.portfolio.trades[0].price, price)
  assert.equal(game.portfolio.trades[0].tick, 1)

  assert.deepEqual(trade(game, 'buy', '', 1), { ok: false, message: 'Please select a stock first.' })
  assert.deepEqual(trade(playRound(game), 'sell', 'CYPLA', 10), {
    ok: false,
    message: 'The round is over. Click New Round to play again.',
  })
})

test('the result adds up: doing nothing returns 0%, and fees count as a loss', () => {
  const idle = getResult(playRound(startPractice('Crash', 1)))
  assert.deepEqual(idle, { totalValue: 1000000, profit: 0, returnPercent: 0, feesPaid: 0 })

  const bought = trade(startPractice('Bull Market', 1), 'buy', 'ONGS', 400) // at Rs 250 each
  assert.ok(bought.ok)
  assert.equal(getResult(bought.game).profit, -100)
  assert.equal(getResult(bought.game).feesPaid, 100)
})

test('a challenge stays secret until the end and cannot be switched', () => {
  const game = startChallenge(11)
  assert.equal(getMarkets(game), null)
  assert.equal(getGoal(game), null)
  assert.equal(getReport(game), null)
  assert.equal(switchScenario(game, 'Crash'), game)
  assert.ok(getMarkets(playRound(game))!.length > 0)
  assert.ok(getReport(playRound(game)))
})

test('a challenge picks all five scenarios about equally', () => {
  const counts: Record<string, number> = {}
  for (let seed = 0; seed < 5000; seed++) {
    const { name } = startChallenge(seed).market.scenario
    counts[name] = (counts[name] ?? 0) + 1
  }
  assert.equal(Object.keys(counts).length, 5)
  for (const count of Object.values(counts)) assert.ok(count > 850 && count < 1150)
})

test('practice lists every market it went through', () => {
  // Choosing again before the first tick just replaces the choice.
  let game = switchScenario(startPractice('Bull Market', 1), 'Sideways')
  assert.deepEqual(getMarkets(game), ['Sideways'])
  assert.equal(getGoal(game), 'End with a profit after fees')

  game = switchScenario(tickGame(game), 'Crash')
  game = switchScenario(tickGame(game), 'Crash')
  assert.deepEqual(getMarkets(game), ['Sideways', 'Crash'])
  assert.equal(getGoal(game), 'Beat buy and hold')

  const finished = playRound(game)
  assert.equal(switchScenario(finished, 'Bull Market'), finished)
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
  const game = playRound(buyEverything(startPractice('Bull Market', 3), 0.99))
  const report = getReport(game)!
  assert.equal(game.record.you.length, 301)
  assert.ok(Math.abs(report.yourReturn - getResult(game).returnPercent) < 1e-9)
  assert.ok(Math.abs(report.yourReturn - report.holdReturn) < 2)
  assert.equal(report.investedTicks, 300)
})

test('a round with too little invested is not graded', () => {
  const idle = getReport(playRound(startPractice('Bear Market', 2)))!
  assert.equal(idle.verdict, 'not graded')
  assert.equal(idle.investedTicks, 0)
  assert.equal(getReport(playRound(buyEverything(startPractice('Bear Market', 2), 0.3)))!.verdict, 'not graded')
})

// Makes a finished-looking round with chosen results, to test the grading alone.
function grade(scenario: PracticeScenario, you: number[], hold: number, investedTicks = 150) {
  const game = startPractice(scenario, 1)
  return getReport({ ...game, record: { you, hold: [0, hold], investedTicks } })!.verdict
}

test('each market is graded by its own goal', () => {
  assert.equal(grade('Bull Market', [0, 51], 50), 'met')
  assert.equal(grade('Bull Market', [0, 49], 50), 'missed')
  assert.equal(grade('Bear Market', [0, -20], -37), 'met')
  assert.equal(grade('Bear Market', [0, -38], -37), 'missed')
  assert.equal(grade('Crash', [0, 20, 8.1, 30], 0), 'met') // falls 9.9% from its high
  assert.equal(grade('Crash', [0, 20, 7, 30], 0), 'missed') // falls 10.8%
  assert.equal(grade('Sideways', [0, 0.5], 10), 'met')
  assert.equal(grade('Sideways', [0, -0.5], -10), 'missed')
  assert.equal(grade('Bull Market', [0, 51], 50, 149), 'not graded')
})

test('numbers use Indian grouping and never show -0.00', () => {
  assert.equal(formatRupees(1000000), '₹10,00,000.00')
  assert.equal(formatRupees(-0.001), '₹0.00')
  assert.equal(formatRupees(-1500), '-₹1,500.00')
  assert.equal(formatPercent(-12.345), '-12.35%')
})
