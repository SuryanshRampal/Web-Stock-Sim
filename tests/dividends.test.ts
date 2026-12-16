// Checks when dividends are paid, who gets them, and that they aren't free money.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stocks } from '../src/data/stocks.ts'
import { DAYS_PER_QUARTER } from '../src/engine/calendar.ts'
import { comingEvents, pastEvents } from '../src/engine/companyNews.ts'
import { announcedPayments, dividendDue, dividendInPrice } from '../src/engine/dividends.ts'
import { startGame, tickGame, trade, type Game } from '../src/engine/game.ts'
import { getDay, isRoundOver, isShutForResults } from '../src/engine/market.ts'
import { getDividends } from '../src/engine/portfolio.ts'
import { getReport } from '../src/engine/report.ts'
import { decodeGame, encodeGame } from '../src/engine/save.ts'
import { dividendsOn, FIRST_START, isResultsEvening, worldOn } from '../src/engine/today.ts'

const MIDDLE = FIRST_START + 20 // a start that isn't a results evening

function buy(game: Game, symbol: string, quantity: number): Game {
  const result = trade(game, 'buy', symbol, quantity)
  assert.ok(result.ok)
  return result.game
}

function sell(game: Game, symbol: string, quantity: number): Game {
  const result = trade(game, 'sell', symbol, quantity)
  assert.ok(result.ok)
  return result.game
}

// Plays until the evening before a company next pays, and returns that game.
function eveBefore(game: Game, symbol: string): Game {
  while (!dividendsOn(game.market.game, getDay(game.market) + 1)[symbol]) game = tickGame(game)
  return game
}

test('the payments add up to what each company announced, and match its accounts', () => {
  for (let game = 0; game < 30; game++) {
    for (const company of worldOn(game, FIRST_START + 100).now.companies) {
      const payments = announcedPayments(company)
      // The first year's payments may fall before the game begins.
      for (let year = 1; year < company.dividends.length; year++) {
        const paid = payments.filter((payment) => payment.year === year)
        assert.equal(paid.reduce((total, { rupees }) => total + rupees, 0), company.dividends[year])
        assert.equal(paid.length, company.dividends[year] > 0 ? { bank: 1, it: 2, group: 1, oil: 3, pharma: company.symbol === 'SUNOPHARMA' ? 2 : 1 }[company.kind] : 0)
        for (const { day, rupees } of paid) {
          const index = Math.ceil(day / DAYS_PER_QUARTER)
          assert.equal(Math.floor(index / 4), year)
          assert.equal(isResultsEvening(day), false) // the market must be open
          assert.equal(dividendDue(company, index), Math.round(rupees * company.shares))
          if (company.quarters[index]) assert.equal(company.quarters[index].dividendPaid, dividendDue(company, index))
        }
      }
    }
  }
})

test('the part of a dividend in the price grows until it is paid, and then is gone', () => {
  for (const company of worldOn(3, FIRST_START + 100).now.companies) {
    const [, , payment] = announcedPayments(company)
    const before = dividendInPrice(company, payment.day - 1)
    assert.ok(before > payment.rupees * 0.95 && before < payment.rupees)
    assert.equal(dividendInPrice(company, payment.day), 0)
  }
})

test('a dividend goes to whoever owned the share the evening before', () => {
  const eve = eveBefore(startGame(6, MIDDLE), 'ICIDIBANK')
  const rupees = dividendsOn(6, getDay(eve.market) + 1).ICIDIBANK

  const owner = tickGame(buy(eve, 'ICIDIBANK', 100))
  assert.equal(getDividends(owner.portfolio), 100 * rupees)
  assert.equal(getDividends(owner.portfolio, 'ICIDIBANK'), 100 * rupees)
  assert.equal(getDividends(owner.portfolio, 'HDBCBANK'), 0)

  // Too late: buying on the day itself, or selling before it.
  assert.equal(getDividends(tickGame(buy(tickGame(eve), 'ICIDIBANK', 100)).portfolio), 0)
  assert.equal(getDividends(tickGame(sell(buy(eve, 'ICIDIBANK', 100), 'ICIDIBANK', 100)).portfolio), 0)
  // Selling on the day itself keeps it, and it is never paid twice.
  assert.equal(getDividends(tickGame(sell(owner, 'ICIDIBANK', 100)).portfolio), 100 * rupees)
  assert.equal(owner.portfolio.cash, buy(eve, 'ICIDIBANK', 100).portfolio.cash + 100 * rupees)
})

test('buy and hold gets its dividends too, so buying everything still tracks it', () => {
  let game = startGame(3, MIDDLE)
  for (const { symbol } of stocks) {
    game = buy(game, symbol, Math.floor((990000 / stocks.length) / game.market.opening.prices[symbol]))
  }
  while (!isRoundOver(game.market)) game = tickGame(game)
  const report = getReport(game)
  assert.ok(report.dividends > 2000)
  assert.ok(Math.abs(report.dividends / 10000 - game.record.holdDividends) < 0.1) // ₹10,000 is 1% of the money
  assert.ok(Math.abs(report.yourReturn - report.holdReturn) < 0.5)
})

test('loading a saved round pays the same dividends again', () => {
  let game = tickGame(buy(eveBefore(startGame(8, MIDDLE), 'RELIANZ'), 'RELIANZ', 50))
  if (isShutForResults(game.market)) game = tickGame(game)
  assert.ok(getDividends(game.portfolio) > 0)
  assert.deepEqual(decodeGame(encodeGame(game)), game)
})

test('buying a share the evening before a dividend earns nothing on average', () => {
  let total = 0
  let count = 0
  for (let game = 0; game < 400; game++) {
    const { market, now } = worldOn(game, FIRST_START + 1)
    now.companies.forEach((company, i) => {
      for (const { day, rupees } of announcedPayments(company)) {
        if (day > FIRST_START) continue
        const { prices } = market.shares[i]
        total += (prices[day] + rupees) / prices[day - 1] - 1
        count++
      }
    })
  }
  // The two fees of 0.1% cost more than this.
  assert.ok(Math.abs(total / count) < 0.0015, `${((total / count) * 100).toFixed(3)}% over ${count} dividends`)
})

test('a company page lists announced dividends as coming, and paid ones as past', () => {
  const day = FIRST_START + 20
  const world = worldOn(2, day)
  const coming = comingEvents(world, 'ONGS').filter((event) => event.type === 'dividend')
  const past = pastEvents(world, 'ONGS').filter((event) => event.type === 'dividend')
  assert.equal(coming.length, 3)
  assert.ok(coming.every((event) => event.day > day))
  assert.ok(past.length >= 5 && past.every((event) => event.day <= day))
})
