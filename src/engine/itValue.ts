// What an IT company's share is worth, worked out in two ways, like bankValue.ts does for
// banks. Here the idea is different, because an IT company needs little money of its own.
// What counts is its yearly profit, and how fast that profit is likely to grow.

import type { ItCompany } from './itCompany.ts'

const AFTER_TAX = 0.75 // about how much of a gain or loss is left after tax
const USUAL_GROWTH = 5 // percent a year, in dollars
const USUAL_MULTIPLE = 23 // what investors pay for ₹1 of yearly profit that grows at the usual rate

// Rupees for every ₹1 of yearly profit. Faster growth is worth more. High interest rates
// make distant profits worth less.
const multiple = (growth: number, interestRate: number) =>
  USUAL_MULTIPLE * Math.exp((growth - USUAL_GROWTH) * 0.028 - (interestRate - 5.75) * 0.04)

// The profit of a quarter without one-time luck, good or bad.
export function ordinaryItProfit(company: ItCompany, index: number): number {
  const { oneOff, profit } = company.quarters[index]
  return profit - (oneOff - company.writeOffs[index]) * AFTER_TAX
}

// Adds up something over four quarters. skip = 0 is the last year, and skip = 4 the one before.
function overYear(company: ItCompany, amountOf: (index: number) => number, skip = 0, count = 4): number {
  const last = company.quarters.length - 1 - skip
  const indexes = Array.from({ length: Math.min(count, last + 1) }, (_, i) => last - i)
  return (indexes.reduce((total, i) => total + amountOf(i), 0) / indexes.length) * 4
}

// The growth that new deals point to. If an order book grows 3% more than it shrinks, the
// work that follows will grow too.
function growthFromDeals(company: ItCompany): number {
  const { quarters, character } = company
  const won = overYear(company, (i) => quarters[i].newDeals - quarters[i].cancelled)
  const done = overYear(company, (i) => quarters[i].dollarRevenue)
  return ((won / done - 1) / character.orderYears) * 100
}

// Rupees per share, knowing everything. The player only sees this at the end.
export function realItWorth(company: ItCompany, interestRate: number): number {
  const { quarters, unadmitted, health, character, pace, shares } = company
  const { revenue, dollarRevenue, orderBook } = quarters.at(-1)!
  // Take out the work that was counted too early, and the loss still waiting in it.
  const inRupees = (dollars: number) => (dollars * revenue) / dollarRevenue
  const honestProfit = overYear(company, (i) =>
    ordinaryItProfit(company, i) - inRupees(unadmitted[i + 1] - unadmitted[i]) * AFTER_TAX)
  const waitingLoss = inRupees(unadmitted.at(-1)!) * AFTER_TAX

  // The work already agreed, the deals it keeps winning, and the danger of one large client.
  const agreed = (orderBook / (pace * 4 * character.orderYears) - 1) * 100
  const danger = Math.max(0, health.clientShare - 9) * 0.22
  const growth = health.growth * 0.8 + limit(agreed, -15, 15) * 0.7 - danger
  return (honestProfit * (1 + growth / 200) * multiple(growth, interestRate) - waitingLoss) / shares
}

// Rupees per share, judging only by the published accounts. Like many real investors, it
// looks mostly at growth so far, and pays less attention to what the deals are saying.
export function publishedItWorth(company: ItCompany, interestRate: number): number {
  const { quarters, shares } = company
  const profit = overYear(company, (i) => ordinaryItProfit(company, i) * 0.7 + quarters[i].profit * 0.3)
  const dollars = (i: number) => quarters[i].dollarRevenue
  // Growth means little until there is a year to compare with, so it counts slowly.
  const trust = limit((quarters.length - 4) / 4, 0, 1)
  let growth = 0
  if (quarters.length > 4) {
    const past = Math.min(4, quarters.length - 4)
    const overall = (overYear(company, dollars, 0, past) / overYear(company, dollars, 4, past) - 1) * 100
    const lately = (overYear(company, dollars, 0, 1) / overYear(company, dollars, 4, 1) - 1) * 100
    growth = (overall - USUAL_GROWTH) * 0.35 + (lately - USUAL_GROWTH) * 0.35
  }
  const expected = USUAL_GROWTH + limit(growth * trust + (growthFromDeals(company) - USUAL_GROWTH) * 0.2, -14, 12)
  return (profit * (1 + expected / 200) * multiple(expected, interestRate)) / shares
}

const limit = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
