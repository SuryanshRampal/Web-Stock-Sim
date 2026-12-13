// Compares the simulated shares with real ones. Run it with "npm run check:prices" after
// changing anything that moves prices.
//
// The real figures were worked out from daily closing prices on Yahoo Finance, from
// January 2014 to December 2026. The banks are HDFC, ICICI, Axis and Kotak Mahindra Bank,
// the IT companies are TCS, Infosys, HCL and Wipro, and the market is the Nifty 50. That
// includes the Covid crash of 2020, except where it says otherwise.

import type { Kind } from '../src/engine/company.ts'
import { DAYS_PER_QUARTER, DAYS_PER_YEAR, measureBeta } from '../src/engine/shareMarket.ts'
import { createWorld, nextDay } from '../src/engine/world.ts'

const GAMES = Number(process.argv[2] ?? 1500)
const QUARTERS = 15

const emptyList = () => ({
  year: [] as number[], gap: [] as number[], swing: [] as number[], resultsDay: [] as number[], season: [] as number[],
  beta: [] as number[], together: [] as number[], days: 0, daysOver5: 0,
})
const measured: Record<Kind, ReturnType<typeof emptyList>> = { bank: emptyList(), it: emptyList() }
const marketYear: number[] = []
const marketSwing: number[] = []

const change = (prices: number[], from: number, to: number) => (prices[to] / prices[from] - 1) * 100
const movesOf = (prices: number[]) => prices.map((_, day) => (day === 0 ? 0 : change(prices, day - 1, day)))

// How much a share swings in a year, from the size of its daily moves.
const swingOf = (prices: number[], end: number) =>
  Math.sqrt(movesOf(prices.slice(end - DAYS_PER_YEAR, end + 1)).reduce((total, move) => total + move ** 2, 0))

// How closely two shares move together from day to day. 1 is always, and 0 is not at all.
function togetherness(a: number[], b: number[]): number {
  const add = (pick: (day: number) => number) => a.reduce((total, _, day) => total + pick(day), 0)
  return add((day) => a[day] * b[day]) / Math.sqrt(add((day) => a[day] ** 2) * add((day) => b[day] ** 2))
}

for (let seed = 1; seed <= GAMES; seed++) {
  let world = createWorld(seed)
  while (world.market.index.length <= QUARTERS * DAYS_PER_QUARTER) world = nextDay(world)
  const { shares, index } = world.market
  const last = index.length - 1

  for (let end = DAYS_PER_YEAR; end <= last; end += DAYS_PER_QUARTER) {
    marketYear.push(change(index, end - DAYS_PER_YEAR, end))
    marketSwing.push(swingOf(index, end))
  }
  for (const kind of ['bank', 'it'] as const) {
    const list = measured[kind]
    const pair = shares.filter((_, i) => world.now.companies[i].kind === kind).map((share) => share.prices)
    list.together.push(togetherness(movesOf(pair[0]), movesOf(pair[1])))
    for (let end = DAYS_PER_YEAR; end <= last; end += DAYS_PER_QUARTER) {
      const years = pair.map((prices) => change(prices, end - DAYS_PER_YEAR, end))
      list.year.push(...years)
      list.gap.push(Math.abs(years[0] - years[1]))
      list.swing.push(...pair.map((prices) => swingOf(prices, end)))
      list.beta.push(...pair.map((prices) => measureBeta(prices.slice(0, end + 1), index.slice(0, end + 1))))
    }
    for (const prices of pair) {
      const moves = movesOf(prices).map(Math.abs)
      list.days += last
      list.daysOver5 += moves.filter((move) => move > 5).length
      // Results come out after the close, so the price reacts on the next day.
      for (let day = DAYS_PER_QUARTER + 1; day + 15 <= last; day += DAYS_PER_QUARTER) {
        list.resultsDay.push(moves[day])
        list.season.push(Math.max(...moves.slice(day - 8, day + (kind === 'bank' ? 15 : 8))))
      }
    }
  }
}

const parts = [0.05, 0.25, 0.5, 0.75, 0.95]
function compare(name: string, values: number[], real: number[], digits = 1) {
  const sorted = values.toSorted((a, b) => a - b)
  const ours = parts.map((part) => sorted[Math.floor(part * (sorted.length - 1))])
  const write = (row: number[]) => row.map((value) => value.toFixed(digits).padStart(8)).join('')
  console.log(`${name}\n  real ${write(real)}\n  ours ${write(ours)}\n`)
}
const average = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length
const perYear = ({ daysOver5, days }: { daysOver5: number; days: number }) => ((daysOver5 / days) * DAYS_PER_YEAR).toFixed(1)

console.log(`${GAMES} games, in percent. Each row runs from a low value to a high one:`)
console.log('         lowest 5%   25%  middle     75% highest 5%\n')
const { bank, it } = measured
compare('Bank share, over a year', bank.year, [-20.3, -0.1, 13.2, 27.2, 58.3])
compare('Gap between two banks, over a year', bank.gap, [1.5, 7.4, 16.2, 28.4, 43.5])
compare('Bank share, swing in a year', bank.swing, [17, 20.3, 24.6, 28.4, 48.5])
compare('Bank results day, without 2020 (27 results days, 2023 to 2026)', bank.resultsDay, [0.1, 0.5, 1.5, 2.8, 4.7])
compare('Biggest day near bank results, without 2020', bank.season, [2, 2.9, 3.6, 4.7, 7.8])
console.log(`Days over 5%, in a year: real 3.9, ours ${perYear(bank)}\n`)

compare('IT share, over a year', it.year, [-28.7, -9.1, 8.3, 25.5, 66.9])
compare('Gap between two IT companies, over a year', it.gap, [1.1, 5.8, 12.6, 22.2, 40.6])
compare('IT share, swing in a year', it.swing, [19, 21.8, 24, 27.2, 36.2])
compare('IT results day (24 results days of TCS and Infosys, 2023 to 2025)', it.resultsDay, [0.6, 1.5, 2.1, 4.5, 7.9])
compare('Biggest day near IT results, without 2020', it.season, [1.8, 2.9, 3.8, 5.3, 8.4])
compare('IT share, beta', it.beta, [0.34, 0.55, 0.71, 0.88, 1.13], 2)
console.log(`How closely two IT shares move together: real 0.53 to 0.60, ours ${average(it.together).toFixed(2)}`)
console.log(`Days over 5%, in a year: real 3.2, ours ${perYear(it)}\n`)

compare('Whole market, over a year', marketYear, [-9.5, 1.7, 10.6, 19.8, 46.1])
compare('Whole market, swing in a year', marketSwing, [9.9, 12.3, 13.9, 16.2, 30.7])
