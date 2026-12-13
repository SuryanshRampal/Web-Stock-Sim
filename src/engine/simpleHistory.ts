// A price history for the companies that don't have accounts yet. It follows the same
// market as the banks, plus the moods of its sector and of the share itself.
//
// This is a stand-in. Once a company has real accounts, shareMarket.ts takes over, as it
// has for the banks, and prices will have better reasons to move.

import { wobble, type RandomSource } from './random.ts'

// Turns a name into a number, so the same company always gets the same history.
const seedFrom = (name: string) => [...name].reduce((seed, letter) => (seed * 31 + letter.charCodeAt(0)) | 0, 7)

// A mood that wanders, and slowly drifts back to calm. One number for each day.
function wanderingMood(name: string, days: number, size: number): number[] {
  const random: RandomSource = { randomState: seedFrom(name) }
  const mood = [0]
  for (let day = 1; day < days; day++) mood.push(mood[day - 1] * (1 - 1 / 55) + wobble(random, size))
  return mood
}

// "index" is the whole market's level, one for each day. The price is exactly
// "knownPrice" on "knownDay", and the rest of the history is built around that.
export function simpleHistory(
  stock: { symbol: string; sector: string; beta: number }, index: number[], knownDay: number, knownPrice: number,
): number[] {
  const sector = wanderingMood(stock.sector, index.length, 0.006)
  const own = wanderingMood(stock.symbol, index.length, 0.0085)
  // A beta of 1.4 means the share moves 1.4% for every 1% the market moves.
  const level = index.map((value, day) => value ** stock.beta * Math.exp(sector[day] + own[day]))
  return level.map((value) => (value / level[knownDay]) * knownPrice)
}
