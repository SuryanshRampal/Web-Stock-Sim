// Compares the simulated shares with real ones. Run it with "npm run check:prices" after
// changing anything that moves prices.
//
// The real figures were worked out from daily closing prices on Yahoo Finance, from
// January 2014 to December 2026. The banks are HDFC, ICICI, Axis and Kotak Mahindra Bank,
// the IT companies are TCS, Infosys, HCL and Wipro, the energy companies are Reliance and
// ONGC, the medicine companies are Sun Pharma and Cipla, and the market is the Nifty 50. That includes the Covid crash of 2020, except
// where it says otherwise.

import type { Kind } from '../src/engine/company.ts'
import { DAYS_PER_QUARTER, DAYS_PER_YEAR } from '../src/engine/calendar.ts'
import { measureBeta } from '../src/engine/shareMarket.ts'
import { createWorld, nextDay } from '../src/engine/world.ts'

const GAMES = Number(process.argv[2] ?? 1500)
const QUARTERS = 15

const emptyList = () => ({
  year: [] as number[], gap: [] as number[], swing: [] as number[], resultsDay: [] as number[], season: [] as number[],
  beta: [] as number[], together: [] as number[], days: 0, daysOver5: 0,
})
const measured: Record<Kind, ReturnType<typeof emptyList>> = { bank: emptyList(), it: emptyList(), group: emptyList(), oil: emptyList(), pharma: emptyList() }
const energyGap: number[] = []
const energyTogether: number[] = []
// How much an energy share moves in a quarter when oil moves 1%, and when the market does.
const quarterMoves: Record<'group' | 'oil', { share: number; market: number; oil: number }[]> = { group: [], oil: [] }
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
  const pricesOf = (kind: Kind) => shares.filter((_, i) => world.now.companies[i].kind === kind).map((share) => share.prices)
  for (const kind of ['bank', 'it', 'group', 'oil', 'pharma'] as const) {
    const list = measured[kind]
    const group = pricesOf(kind)
    if (group.length === 2) list.together.push(togetherness(movesOf(group[0]), movesOf(group[1])))
    for (let end = DAYS_PER_YEAR; end <= last; end += DAYS_PER_QUARTER) {
      const years = group.map((prices) => change(prices, end - DAYS_PER_YEAR, end))
      list.year.push(...years)
      if (group.length === 2) list.gap.push(Math.abs(years[0] - years[1]))
      list.swing.push(...group.map((prices) => swingOf(prices, end)))
      list.beta.push(...group.map((prices) => measureBeta(prices.slice(0, end + 1), index.slice(0, end + 1))))
    }
    for (const prices of group) {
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
  const [relianz] = pricesOf('group')
  const [ongs] = pricesOf('oil')
  energyTogether.push(togetherness(movesOf(relianz), movesOf(ongs)))
  for (let end = DAYS_PER_YEAR; end <= last; end += DAYS_PER_QUARTER) {
    energyGap.push(Math.abs(change(relianz, end - DAYS_PER_YEAR, end) - change(ongs, end - DAYS_PER_YEAR, end)))
    const step = (prices: number[]) => Math.log(prices[end - 20] / prices[end - 20 - DAYS_PER_QUARTER])
    for (const [kind, prices] of [['group', relianz], ['oil', ongs]] as const) {
      quarterMoves[kind].push({ share: step(prices), market: step(index), oil: step(world.market.oil) })
    }
  }
}

// How much a share follows the market and the oil price, when both are moving at once.
function follows(moves: { share: number; market: number; oil: number }[]) {
  const add = (pick: (move: (typeof moves)[number]) => number) => moves.reduce((total, move) => total + pick(move), 0)
  const [mm, mo, oo] = [add((m) => m.market ** 2), add((m) => m.market * m.oil), add((m) => m.oil ** 2)]
  const [sm, so] = [add((m) => m.share * m.market), add((m) => m.share * m.oil)]
  const whole = mm * oo - mo * mo
  return { market: ((sm * oo - so * mo) / whole).toFixed(2), oil: ((so * mm - sm * mo) / whole).toFixed(2) }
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
const { bank, it, group, oil, pharma } = measured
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

compare('Relianz (real: Reliance), over a year', group.year, [-12.3, 0.4, 16.5, 34.5, 65.4])
compare('Oil & Natural Gas Syndicate (real: ONGC), over a year', oil.year, [-44, -18.3, -1.4, 27.2, 74.3])
compare('Gap between the two energy companies, over a year', energyGap, [2.2, 12.8, 31.8, 45.2, 90.2])
compare('Relianz, swing in a year', group.swing, [18.9, 21.5, 24.4, 27.3, 45.4])
compare('Oil & Natural Gas Syndicate, swing in a year', oil.swing, [20.8, 23.9, 30.8, 36.3, 53.2])
compare('Energy results day (25 results days, 2023 to 2026)', [...group.resultsDay, ...oil.resultsDay], [0.3, 0.8, 2, 2.9, 3.5])
compare('Biggest day near Relianz results, without 2020', group.season, [1.8, 2.6, 3.3, 4.2, 5.3])
compare('Biggest day near Oil & Natural Gas Syndicate results, without 2020', oil.season, [2, 2.7, 3.8, 4.8, 7.5])
compare('Relianz, beta', group.beta, [0.75, 1, 1.11, 1.19, 1.37], 2)
compare('Oil & Natural Gas Syndicate, beta', oil.beta, [0.17, 0.7, 1.02, 1.1, 1.7], 2)
console.log(`How closely the two move together: real 0.37, ours ${average(energyTogether).toFixed(2)}`)
console.log(`Days over 5%, in a year: Relianz real 3.0, ours ${perYear(group)}. Oil & Natural Gas Syndicate real 6.6, ours ${perYear(oil)}`)
const [groupFollows, oilFollows] = [follows(quarterMoves.group), follows(quarterMoves.oil)]
console.log(`Relianz, for each 1% that oil moves in a quarter: real 0.10%, ours ${groupFollows.oil}%. For the market: real 0.78%, ours ${groupFollows.market}%`)
console.log(`Oil & Natural Gas Syndicate, for oil: real 0.38%, ours ${oilFollows.oil}%. For the market: real 0.89%, ours ${oilFollows.market}%\n`)

compare('Medicine share, over a year', pharma.year, [-24.9, -8.6, 8.2, 27.9, 63.5])
compare('Gap between the two medicine companies, over a year', pharma.gap, [1.8, 6.5, 13.9, 24.3, 40.7])
compare('Medicine share, swing in a year', pharma.swing, [18.5, 21.2, 25.6, 29.7, 37.9])
compare('Medicine results day (24 results days, 2023 to 2026)', pharma.resultsDay, [0.3, 1.8, 2.6, 4, 8.2])
compare('Biggest day near medicine results, without 2020', pharma.season, [2.1, 3.1, 4.1, 5.4, 8.5])
compare('Medicine share, beta', pharma.beta, [0.32, 0.47, 0.63, 0.79, 1], 2)
console.log(`How closely two medicine shares move together: real 0.41, ours ${average(pharma.together).toFixed(2)}`)
console.log(`Days over 5%, in a year: real 3.9, ours ${perYear(pharma)}\n`)

compare('Whole market, over a year', marketYear, [-9.5, 1.7, 10.6, 19.8, 46.1])
compare('Whole market, swing in a year', marketSwing, [9.9, 12.3, 13.9, 16.2, 30.7])
