// Checks the market rules. Run with: npm test

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { events } from '../src/data/events.ts'
import { stocks } from '../src/data/stocks.ts'
import {
  applyEvent,
  changeScenario,
  createMarket,
  isRoundOver,
  ROUND_LENGTH,
  tickMarket,
  triggerEvent,
  type Market,
} from '../src/engine/market.ts'
import { describeScenario, type ScenarioName } from '../src/engine/scenarios.ts'

const allScenarios: ScenarioName[] = ['Bull Market', 'Bear Market', 'Sideways', 'Crash', 'Realistic']

function playRound(market: Market): Market {
  while (!isRoundOver(market)) market = tickMarket(market)
  return market
}

// Checks two numbers are equal, allowing for tiny rounding differences.
function assertClose(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} should be ${expected}`)
}

test('there are 8 stocks and 20 events, and every company event has a real target', () => {
  assert.equal(stocks.length, 8)
  assert.equal(events.length, 20)
  for (const event of events) {
    assert.ok(Math.abs(event.impactPercent) <= 50)
    if (event.type === 'company') assert.ok(stocks.some((stock) => stock.symbol === event.symbol))
  }
})

test('the same seed always gives the same round', () => {
  for (const name of allScenarios) {
    assert.deepEqual(playRound(createMarket(name, 7)), playRound(createMarket(name, 7)))
  }
})

test('a tick leaves the old market unchanged', () => {
  const market = createMarket('Crash', 1)
  const before = structuredClone(market)
  tickMarket(market)
  assert.deepEqual(market, before)
})

test('a round stops at 300 ticks and blocks events after that', () => {
  const finished = playRound(createMarket('Sideways', 3))
  assert.equal(finished.tick, ROUND_LENGTH)
  assert.equal(tickMarket(finished), finished)
  assert.equal(triggerEvent(finished), finished)
  assert.equal(changeScenario(finished, 'Crash'), finished)
})

test('company news moves one stock, sector news moves the sector, market news uses beta', () => {
  const company = createMarket('Sideways', 1)
  applyEvent(company, { type: 'company', symbol: 'TRCS', impactPercent: 3, headline: 'x' })
  assertClose(company.prices.TRCS, 3090)
  assert.equal(company.prices.INFX, 1500)

  const sector = createMarket('Sideways', 1)
  applyEvent(sector, { type: 'sector', sector: 'Banking', impactPercent: -4, headline: 'x' })
  assertClose(sector.prices.HDBCBANK, 960)
  assertClose(sector.prices.ICIDIBANK, 1344) // also -4%, beta is not used
  assert.equal(sector.prices.TRCS, 3000)

  const wide = createMarket('Sideways', 1)
  applyEvent(wide, { type: 'market', impactPercent: -5, headline: 'x' })
  assertClose(wide.prices.ONGS, 250 * 0.93) // beta 1.4, so -7%
  assertClose(wide.prices.CYPLA, 1500 * 0.97) // beta 0.6, so -3%
})

test('prices never go below Rs 1', () => {
  const market = createMarket('Sideways', 1)
  for (let i = 0; i < 50; i++) {
    applyEvent(market, { type: 'market', impactPercent: -50, headline: 'x' })
  }
  for (const price of Object.values(market.prices)) assert.equal(price, 1)
})

// Plays to the end and returns every tick where the market fell by a crash amount.
// Even the worst news is only -10%, so a 15% fall must be the crash.
function findCrashes(market: Market): number[] {
  const crashes: number[] = []
  while (!isRoundOver(market)) {
    const next = tickMarket(market)
    if (next.prices.TRCS < market.prices.TRCS * 0.85) crashes.push(next.tick)
    market = next
  }
  return crashes
}

test('a crash happens exactly once, at a random tick from 31 to 241', () => {
  const ticks = new Set<number>()
  for (let seed = 0; seed < 300; seed++) {
    const crashes = findCrashes(createMarket('Crash', seed))
    assert.equal(crashes.length, 1)
    assert.ok(crashes[0] >= 31 && crashes[0] <= 241, `crashed at ${crashes[0]}`)
    ticks.add(crashes[0])
  }
  assert.ok(ticks.size > 100)
})

test('a crash does not happen again after saving and loading', () => {
  let market = createMarket('Crash', 5)
  while (market.scenario.name === 'Crash' && market.scenario.ticksUntilCrash !== null) {
    market = tickMarket(market)
  }
  // Turn it into text and back, the way a save file will.
  const loaded: Market = JSON.parse(JSON.stringify(market))
  assert.deepEqual(findCrashes(loaded), [])
  assert.deepEqual(playRound(loaded), playRound(market))
})

test('switching to Crash late in a round still crashes before the end', () => {
  let market = createMarket('Bull Market', 4)
  while (market.tick < ROUND_LENGTH - 1) {
    market = tickMarket(market)
    if (market.tick % 13 === 0 || market.tick === ROUND_LENGTH - 1) {
      assert.equal(findCrashes(changeScenario(market, 'Crash')).length, 1)
    }
  }
})

test('switching scenario keeps the prices and tick count', () => {
  const before = tickMarket(createMarket('Bull Market', 2))
  const after = changeScenario(before, 'Crash')
  assert.equal(after.tick, before.tick)
  assert.deepEqual(after.prices, before.prices)
  assert.equal(after.scenario.name, 'Crash')
})

test('the Realistic reveal lists the hidden markets with no repeats in a row', () => {
  for (let seed = 0; seed < 300; seed++) {
    const { scenario } = playRound(createMarket('Realistic', seed))
    assert.ok(scenario.name === 'Realistic')
    // Every crash in the reveal really happened.
    const crashesListed = scenario.history.filter((name) => name === 'Crash').length
    assert.equal(findCrashes(createMarket('Realistic', seed)).length, crashesListed)
    scenario.history.forEach((name, i) => assert.notEqual(name, scenario.history[i - 1]))
    assert.equal(describeScenario(scenario), `Realistic (${scenario.history.join(' -> ')})`)
  }
})
