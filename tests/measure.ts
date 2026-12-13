// Plays thousands of rounds and prints how each market behaves, to compare with
// the old Java app. It buys equal amounts of all 8 stocks and holds them.
// The crash now hits at a random tick instead of the first one, but someone who
// holds from the start still goes through it, so the numbers should stay close.
// Run with: npm run measure

import { stocks } from '../src/data/stocks.ts'
import { createMarket, isRoundOver, tickMarket, type Market } from '../src/engine/market.ts'
import type { ScenarioName } from '../src/engine/scenarios.ts'

const ROUNDS = 20000

// What the Java engine measured:
// [bad round %, typical %, good round %, rounds that end up %, median drawdown %]
const javaResults: Record<ScenarioName, number[]> = {
  'Bull Market': [31, 54, 72, 100, 2],
  'Bear Market': [-46, -37, -30, 0, 38],
  Crash: [-42, -28, -12, 0, 32],
  Sideways: [-20, -3.5, 14, 37, 11.5],
  Realistic: [-38, -5, 33, 40, 18],
}

// The value of Rs 1 split equally across all 8 stocks at the start.
function holdValue(market: Market): number {
  let total = 0
  for (const stock of stocks) total += market.prices[stock.symbol] / market.opening.prices[stock.symbol]
  return total / stocks.length
}

// Returns the value a given part of the way through a sorted list. 0.5 is the middle.
function percentile(values: number[], part: number): number {
  const sorted = values.toSorted((a, b) => a - b)
  return sorted[Math.floor(part * (sorted.length - 1))]
}

for (const [name, java] of Object.entries(javaResults)) {
  const returns: number[] = []
  const drawdowns: number[] = []

  for (let seed = 0; seed < ROUNDS; seed++) {
    let market = createMarket(name as ScenarioName, seed)
    let peak = 1
    let worstFall = 0
    while (!isRoundOver(market)) {
      market = tickMarket(market)
      const value = holdValue(market)
      peak = Math.max(peak, value)
      worstFall = Math.max(worstFall, (peak - value) / peak)
    }
    returns.push((holdValue(market) - 1) * 100)
    drawdowns.push(worstFall * 100)
  }

  const web = [
    percentile(returns, 0.05),
    percentile(returns, 0.5),
    percentile(returns, 0.95),
    (returns.filter((value) => value > 0).length / ROUNDS) * 100,
    percentile(drawdowns, 0.5),
  ]
  console.log(name)
  console.log('  web ', web.map((value) => value.toFixed(1)).join('  '))
  console.log('  java', java.map((value) => value.toFixed(1)).join('  '))
}
