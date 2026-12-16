// Checks the economy: that it stays believable, and that its causes have the right effects.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  addQuarter,
  createEconomy,
  type Economy,
  type EconomyQuarter,
  type Surprise,
} from '../src/engine/economy.ts'

const HISTORY = 12
const YEAR = 4

// Compares the same economy with and without a surprise, over many different seeds.
// Returns how much the surprise changed things on average, one entry per quarter.
function effectOf(surprise: Surprise, part: Exclude<keyof EconomyQuarter, 'surprise' | 'medicineNews'>): number[] {
  const RUNS = 1000
  const effect = Array<number>(YEAR).fill(0)
  for (let seed = 0; seed < RUNS; seed++) {
    const start: Economy = { ...createEconomy(seed, HISTORY), current: null }
    let hit = start
    let calm = start
    for (let i = 0; i < YEAR; i++) {
      hit = addQuarter(hit, i === 0 ? surprise : undefined)
      calm = addQuarter(calm)
      effect[i] += (hit.quarters.at(-1)![part] - calm.quarters.at(-1)![part]) / RUNS
    }
  }
  return effect
}

test('the same seed gives the same economy, and another seed gives a different one', () => {
  assert.deepEqual(createEconomy(5, HISTORY), createEconomy(5, HISTORY))
  assert.notDeepEqual(createEconomy(5, HISTORY).quarters, createEconomy(6, HISTORY).quarters)
})

test('an economy has the length of history that was asked for', () => {
  for (const length of [1, 4, 12, 16]) assert.equal(createEconomy(1, length).quarters.length, length)
})

test('adding a quarter leaves the original alone, so other futures can be tried', () => {
  const now = createEconomy(9, HISTORY)
  const before = structuredClone(now)
  const oneFuture = addQuarter(now)
  const anotherFuture = addQuarter({ ...now, randomState: 12345 })
  assert.deepEqual(now, before)
  assert.deepEqual(oneFuture.quarters.slice(0, HISTORY), before.quarters)
  assert.notDeepEqual(oneFuture.quarters.at(-1), anotherFuture.quarters.at(-1))
})

test('every number stays believable across 5,000 economies', () => {
  for (let seed = 0; seed < 5000; seed++) {
    const { quarters } = createEconomy(seed, HISTORY + YEAR)
    quarters.forEach((quarter, i) => {
      const { growth, inflation, interestRate, oil, rupee } = quarter
      const where = `seed ${seed}, quarter ${i}: ${JSON.stringify(quarter)}`
      assert.ok(growth > 1 && growth < 11, where)
      assert.ok(inflation > -1 && inflation < 10, where)
      assert.ok(interestRate >= 3.5 && interestRate <= 9, where)
      assert.ok(oil > 20 && oil < 180, where)
      assert.ok(rupee > 65 && rupee < 125, where)
      // The Reserve Bank only moves in quarter-percent steps, half a percent at most.
      assert.ok(Number.isInteger(interestRate * 4), where)
      if (i > 0) assert.ok(Math.abs(interestRate - quarters[i - 1].interestRate) <= 0.5, where)
    })
  }
})

test('an oil spike raises prices first and interest rates later, and weakens the rupee', () => {
  assert.ok(effectOf('oil spike', 'oil')[0] > 15)
  assert.ok(effectOf('oil spike', 'inflation')[0] > 0.4)
  const rates = effectOf('oil spike', 'interestRate')
  assert.ok(rates[2] > rates[0] && rates[0] > 0)
  assert.ok(effectOf('oil spike', 'rupee')[1] > 1)
  assert.ok(effectOf('oil spike', 'growth')[0] < 0)
})

test('a world slowdown hurts growth, and the Reserve Bank cuts rates to help', () => {
  assert.ok(effectOf('world slowdown', 'growth')[1] < -1)
  assert.ok(effectOf('world slowdown', 'interestRate')[3] < -0.3)
})

test('a poor monsoon raises prices, and a good one lowers them', () => {
  assert.ok(effectOf('poor monsoon', 'inflation')[0] > 0.8)
  assert.ok(effectOf('good monsoon', 'inflation')[0] < -0.8)
})
