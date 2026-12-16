// Checks the share market: that prices stay believable, that they react to the right
// things, and that thinking helps without ever being certain.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Bank } from '../src/engine/bank.ts'
import { getYears } from '../src/engine/bankAccounts.ts'
import { createCompanies, realWorth } from '../src/engine/company.ts'
import { createEconomy } from '../src/engine/economy.ts'
import { DAYS_PER_QUARTER } from '../src/engine/calendar.ts'
import { addDay, measureBeta, publishResults } from '../src/engine/shareMarket.ts'
import { createWorld, HISTORY, isResultsDay, nextDay, openResults, type World } from '../src/engine/world.ts'

const START = (HISTORY - 1) * DAYS_PER_QUARTER // the last day before the game starts

function playQuarters(world: World, quarters: number): World {
  for (let i = 0; i < quarters * DAYS_PER_QUARTER; i++) world = nextDay(world)
  return world
}
const average = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length
const banksIn = (world: World) => world.now.companies.filter((company): company is Bank => company.kind === 'bank')
const share = (values: boolean[]) => average(values.map(Number)) // the part that is true, from 0 to 1

test('the same seed gives the same prices, and another seed gives different ones', () => {
  assert.deepEqual(playQuarters(createWorld(3), 1), playQuarters(createWorld(3), 1))
  assert.notDeepEqual(createWorld(3).market.index, createWorld(4).market.index)
})

test('a game has the same companies as the files made for it', () => {
  for (const seed of [1, 7, 11]) {
    assert.deepEqual(createWorld(seed).now.companies, createCompanies(createEconomy(seed, HISTORY), seed))
  }
})

test('a new day leaves the original world alone', () => {
  const world = createWorld(5)
  const before = structuredClone(world)
  nextDay(world)
  assert.deepEqual(world, before)
})

test('results come out only when the quarter is over', () => {
  let world = createWorld(6)
  assert.throws(() => openResults(world))
  const firstDay = world
  world = playQuarters(world, 1)
  assert.ok(isResultsDay(world))
  // Nothing new is published until then, and then it is exactly what was coming.
  assert.equal(world.now, firstDay.now)
  const after = openResults(world)
  assert.deepEqual(after.now, firstDay.coming)
  assert.equal(after.day, 0)
  assert.equal(after.market.index.length, world.market.index.length)
})

test('prices stay believable across 300 games', () => {
  for (let seed = 0; seed < 300; seed++) {
    const { market, now } = playQuarters(createWorld(seed), 4)
    assert.equal(market.index.length, START + 4 * DAYS_PER_QUARTER + 1)
    market.shares.forEach((share, i) => {
      assert.equal(share.prices.length, market.index.length)
      assert.equal(share.worth.length, now.companies[i].quarters.length)
      // One forecast for every published quarter, and one for the quarter under way.
      assert.equal(share.forecasts.length, now.companies[i].quarters.length + 1)
      for (let day = 1; day < share.prices.length; day++) {
        const change = share.prices[day] / share.prices[day - 1] - 1
        assert.ok(share.prices[day] > 50 && share.prices[day] < 15000, `seed ${seed}, day ${day}`)
        assert.ok(Math.abs(change) < 0.4, `seed ${seed}, day ${day}: moved ${change}`)
      }
      const beta = measureBeta(share.prices, market.index)
      // One year of prices only gives a rough measure, so this is a wide range.
      assert.ok(beta > 0.2 && beta < 2, `seed ${seed}: beta ${beta}`)
    })
  }
})

test('beta compares a share with the market', () => {
  const { index } = createWorld(8).market
  assert.ok(Math.abs(measureBeta(index, index) - 1) < 1e-9)
  // A share that swings twice as much every day has a beta of 2.
  const double = [100]
  for (let day = 1; day < index.length; day++) {
    double.push(double[day - 1] * (1 + 2 * (index[day] / index[day - 1] - 1)))
  }
  assert.ok(Math.abs(measureBeta(double, index) - 2) < 1e-9)
})

test('an oil spike pulls the whole market down, mostly on the day it arrives', () => {
  const firstDay: number[] = []
  const later: number[] = []
  for (let seed = 0; seed < 300; seed++) {
    const { market, now, coming } = createWorld(seed)
    const before = now.economy.quarters.at(-1)!
    const spike = { ...coming.economy.quarters.at(-1)!, surprise: 'oil spike' as const }
    let today = { ...market, newsDay: 5, push: 0 }
    for (let day = 0; day < 30; day++) today = addDay(today, day, now.companies, before, spike)
    const { index } = today
    const newsDay = index.length - 1 - 24 // day 5 of the 30, counting from 0
    firstDay.push(index[newsDay] / index[newsDay - 1] - 1)
    later.push(index.at(-1)! / index[newsDay] - 1)
  }
  // Selling after reading the news is too late to avoid most of the fall.
  assert.ok(average(firstDay) < -0.055, `${average(firstDay)}`)
  assert.ok(average(later) > -0.04, `${average(later)}`)
})

test('it is the surprise that moves a price, not the result itself', () => {
  const { market, coming } = playQuarters(createWorld(10), 1)
  const rate = coming.economy.quarters.at(-1)!.interestRate
  const beliefAfter = (belief: number) => {
    const shares = market.shares.map((share) => ({ ...share, belief }))
    return publishResults({ ...market, shares }, coming.companies, rate).shares[0].belief
  }
  // The same results please investors who expected little, and disappoint those who expected a lot.
  assert.ok(beliefAfter(100) > 100)
  assert.ok(beliefAfter(5000) < 5000)
})

test('hidden trouble lowers the real worth, even when the accounts look the same', () => {
  const [bank] = banksIn(createWorld(12))
  const hiding: Bank = { ...bank, unadmitted: bank.unadmitted.map((amount, i) => amount + i * 800) }
  assert.ok(realWorth(hiding, 6) < realWorth(bank, 6) * 0.95)
})

test('prices often fall after better profits, and results days have no easy pattern', () => {
  const fell: boolean[] = []
  const repeated: boolean[] = []
  for (let seed = 0; seed < 400; seed++) {
    const { market, now } = playQuarters(createWorld(seed), 4)
    market.shares.forEach((share, i) => {
      const { quarters } = now.companies[i]
      const move = (q: number) => share.prices[q * DAYS_PER_QUARTER + 1] - share.prices[q * DAYS_PER_QUARTER]
      for (let q = 8; q < quarters.length - 1; q++) {
        if (quarters[q].profit > quarters[q - 4].profit) fell.push(move(q) < 0)
        if (q > 8) repeated.push(move(q) > 0 === move(q - 1) > 0)
      }
    })
  }
  assert.ok(share(fell) > 0.35 && share(fell) < 0.55, `fell after better profits: ${share(fell)}`)
  assert.ok(share(repeated) > 0.45 && share(repeated) < 0.62, `repeated the last move: ${share(repeated)}`)
})

test('between the banks, knowing the real worth helps, chasing growth does not, and nothing is certain', () => {
  const knowing: boolean[] = []
  const chasing: boolean[] = []
  const halfYears: number[] = []
  for (let seed = 0; seed < 800; seed++) {
    const start = createWorld(seed)
    const { market } = playQuarters(start, 2)
    const returns = market.shares.slice(0, 2).map(({ prices }) => prices.at(-1)! / prices[START] - 1)
    halfYears.push(...returns)
    // Picks the share with the higher score, and checks whether it did better over half a year.
    const wasRight = (scores: number[]) => (scores[0] > scores[1]) === (returns[0] > returns[1])
    knowing.push(wasRight(start.market.shares.slice(0, 2).map(({ worth, prices }) => worth.at(-1)! / prices.at(-1)!)))
    chasing.push(wasRight(banksIn(start).map((bank) => {
      const [, last, now] = getYears(bank)
      return now.profit / last.profit
    })))
  }
  assert.ok(share(knowing) > 0.58 && share(knowing) < 0.75, `knowing: ${share(knowing)}`)
  assert.ok(share(chasing) > 0.4 && share(chasing) < 0.57, `chasing: ${share(chasing)}`)
  // Over half a year, shares can lose money as well as make it.
  assert.ok(share(halfYears.map((value) => value < 0)) > 0.2)
  assert.ok(average(halfYears) > 0 && average(halfYears) < 0.1)
})

test('results days move prices about as much as they do for real banks', () => {
  const moves: number[] = []
  for (let seed = 1; seed <= 200; seed++) {
    for (const { prices } of createWorld(seed).market.shares.slice(0, 2)) {
      for (let day = DAYS_PER_QUARTER + 1; day < prices.length; day += DAYS_PER_QUARTER) {
        moves.push(Math.abs(prices[day] / prices[day - 1] - 1) * 100)
      }
    }
  }
  moves.sort((a, b) => a - b)
  const middle = moves[Math.floor(moves.length / 2)]
  const wild = moves[Math.floor(moves.length * 0.95)]
  // For HDFC and ICICI Bank, the middle move was 1.5%, and about one in twenty passed 4.7%.
  assert.ok(middle > 1 && middle < 2.3, `middle ${middle}`)
  assert.ok(wild > 3.5 && wild < 7, `wild ${wild}`)
})
