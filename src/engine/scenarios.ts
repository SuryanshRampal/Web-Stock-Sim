// The five kinds of market. A scenario decides how the WHOLE market moves on
// each tick. market.ts then works out the move for each stock.

import { randomBetween, randomWhole, type RandomSource } from './random.ts'

export type ScenarioName = 'Bull Market' | 'Bear Market' | 'Sideways' | 'Crash' | 'Realistic'

// The crash lands after 10% to 80% of the ticks it has. In a full round that is
// after 30 to 240 ticks: late enough to have bought shares, early enough to react.
const EARLIEST_CRASH = 0.1
const LATEST_CRASH = 0.8

// Everything a scenario needs to remember. It is plain data, so a save file can
// store all of it. The old app didn't save the crash, so loading crashed it twice.
// ticksUntilCrash is null once the crash has happened.
export type Scenario =
  | { name: 'Bull Market' | 'Bear Market' | 'Sideways' }
  | { name: 'Crash'; ticksUntilCrash: number | null }
  | { name: 'Realistic'; hidden: Scenario; ticksLeft: number; history: ScenarioName[] }

// ticksAvailable is how many ticks this scenario can run for.
export function createScenario(
  name: ScenarioName,
  random: RandomSource,
  ticksAvailable: number,
): Scenario {
  if (name === 'Crash') {
    const earliest = Math.floor(ticksAvailable * EARLIEST_CRASH)
    const latest = Math.floor(ticksAvailable * LATEST_CRASH)
    return { name, ticksUntilCrash: randomWhole(random, earliest, latest) }
  }
  if (name === 'Realistic') {
    const ticksLeft = pickHiddenLength(random, ticksAvailable)
    const hidden = pickHiddenScenario(null, random, ticksLeft)
    return { name, hidden, ticksLeft, history: [hidden.name] }
  }
  return { name }
}

// Returns the market's move for this tick, as a percentage. 0.3 means +0.3%.
// It also updates the scenario, for example to remember that the crash happened.
// ticksAvailable is how many ticks are left in the round, counting this one.
export function nextMarketMove(
  scenario: Scenario,
  random: RandomSource,
  ticksAvailable: number,
): number {
  switch (scenario.name) {
    case 'Bull Market':
      return randomBetween(random, -0.2, 0.5)
    case 'Bear Market':
      return randomBetween(random, -0.5, 0.2)
    case 'Sideways':
      return randomBetween(random, -0.8, 0.8)

    case 'Crash':
      // Ordinary ups and downs, with one big fall somewhere in the middle.
      if (scenario.ticksUntilCrash === 0) {
        scenario.ticksUntilCrash = null
        return randomBetween(random, -30, -20)
      }
      if (scenario.ticksUntilCrash !== null) scenario.ticksUntilCrash--
      return randomBetween(random, -1, 1)

    case 'Realistic':
      // Secretly uses another scenario, and switches when its time is up.
      if (scenario.ticksLeft === 0) {
        scenario.ticksLeft = pickHiddenLength(random, ticksAvailable)
        scenario.hidden = pickHiddenScenario(scenario.hidden, random, scenario.ticksLeft)
        // List repeats in a row only once.
        if (scenario.history.at(-1) !== scenario.hidden.name) {
          scenario.history.push(scenario.hidden.name)
        }
      }
      scenario.ticksLeft--
      return nextMarketMove(scenario.hidden, random, ticksAvailable)
  }
}

// The text for the end of the round, like "Realistic (Bull Market -> Sideways)".
export function describeScenario(scenario: Scenario): string {
  if (scenario.name !== 'Realistic') return scenario.name
  return `Realistic (${scenario.history.join(' -> ')})`
}

// Chances: Bull 35%, Sideways 35%, Bear 25%, Crash 5%.
function pickHiddenScenario(
  current: Scenario | null,
  random: RandomSource,
  length: number,
): Scenario {
  const number = randomWhole(random, 0, 99)
  let name: ScenarioName = 'Crash'
  if (number < 35) name = 'Bull Market'
  else if (number < 70) name = 'Sideways'
  // Two crashes in a row would be too extreme, so the second becomes a bear market.
  else if (number < 95 || current?.name === 'Crash') name = 'Bear Market'
  return createScenario(name, random, length)
}

// Each hidden scenario lasts 30 to 90 ticks, or until the round ends.
function pickHiddenLength(random: RandomSource, ticksAvailable: number): number {
  return Math.min(randomWhole(random, 30, 90), ticksAvailable)
}
