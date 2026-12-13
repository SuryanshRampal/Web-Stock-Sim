// What a bank's share is worth, worked out in two ways.
//
// 1. Real worth, using everything, including the problems the bank hasn't admitted.
// 2. What the published accounts suggest. This is all that most investors have.
//
// Both use the same idea. A share starts with the bank's own money behind it (its book
// value). If the bank earns more on that money than investors could expect elsewhere,
// the share is worth more than its book value. If it earns less, it is worth less.

import type { Bank } from './bank.ts'
import type { Quarter } from './bankAccounts.ts'

const AFTER_TAX = 0.75 // about how much of a gain or loss is left after tax
const LOSS_ON_BAD_LOAN = 0.65 // a bank gets some of its money back, but not most of it
const NORMAL_COVER = 73 // what a careful bank sets aside for bad loans, in percent
const NORMAL_LOAN_GROWTH = 12
const LOOK_AHEAD = 0.5 // how strongly investors expect a recent change to carry on
const REWARD = 21 // how much investors pay for each extra bit of return

// The yearly return investors want from a bank share, in percent. When the Reserve Bank
// raises its rate, safe deposits pay more, so investors want more from shares too.
export function wantedReturn(interestRate: number): number {
  return 9.7 + (interestRate - 5.75) * 0.45
}

function worthOf(bookValue: number, returnOnEquity: number, interestRate: number): number {
  const extra = ((returnOnEquity - wantedReturn(interestRate)) / 100) * REWARD
  // Below book value the price falls more and more slowly, because some investors always
  // hope for a recovery. Without this, a weak bank's price would leap at every result.
  const timesBook = extra >= 0 ? 1 + extra : Math.exp(extra)
  return bookValue * Math.max(0.3, timesBook)
}

// The profit of a quarter without one-time luck, good or bad.
export function ordinaryBankProfit(bank: Bank, index: number): number {
  const { oneOff, profit } = bank.quarters[index]
  return profit - oneOff * AFTER_TAX + bank.bigFailures[index] * LOSS_ON_BAD_LOAN * AFTER_TAX
}

// Profit as a yearly percentage of the bank's own money, over some recent quarters.
// skip = 0 and count = 4 means the last year. skip = 4 leaves out the last year.
function yearlyReturn(bank: Bank, profitOf: (index: number) => number, skip = 0, count = 4): number {
  const last = bank.quarters.length - 1 - skip
  const indexes = Array.from({ length: Math.min(count, last + 1) }, (_, i) => last - i)
  const profit = (indexes.reduce((total, i) => total + profitOf(i), 0) * 4) / indexes.length
  return (profit / averageEquity(indexes.map((i) => bank.quarters[i]))) * 100
}
const averageEquity = (quarters: Quarter[]) =>
  quarters.reduce((total, quarter) => total + quarter.sheet.equity, 0) / quarters.length

// The bank's own money, after taking off dividends it has yet to pay. They build up a
// little each quarter, so the share doesn't seem to lose value all at once when the
// yearly dividend is paid in the second quarter.
function ownMoney(bank: Bank): number {
  const season = (bank.quarters.length - 1) % 4
  const partOwed = [1.25, 0.5, 0.75, 1][season]
  return bank.quarters.at(-1)!.sheet.equity - bank.dividends.at(-1)! * bank.shares * partOwed
}

// Rupees per share, knowing everything. The player only sees this at the end.
export function realBankWorth(bank: Bank, interestRate: number): number {
  const now = bank.quarters.at(-1)!
  // Count the losses the bank hasn't owned up to, and top up its safety money.
  const hiddenLosses = bank.unadmitted.at(-1)! * LOSS_ON_BAD_LOAN
  const missingCover = Math.max(0, (now.badLoans * NORMAL_COVER) / 100 - now.setAside)
  const equity = ownMoney(bank) - (hiddenLosses + missingCover) * AFTER_TAX

  const honestReturn = yearlyReturn(bank, (i) => {
    const newlyHidden = bank.unadmitted[i + 1] - bank.unadmitted[i]
    return ordinaryBankProfit(bank, i) - newlyHidden * LOSS_ON_BAD_LOAN * AFTER_TAX
  })
  return worthOf(equity / bank.shares, honestReturn, interestRate)
}

// Rupees per share, judging only by the published accounts. Like many real investors,
// it is impressed by fast growth, and only partly sees through one-time gains.
export function publishedBankWorth(bank: Bank, interestRate: number): number {
  const now = bank.quarters.at(-1)!
  const yearAgo = bank.quarters.at(-5) ?? bank.opening
  const years = bank.quarters.length >= 5 ? 1 : bank.quarters.length / 4
  const loanGrowth = ((now.grossLoans / yearAgo.grossLoans) ** (1 / years) - 1) * 100
  // One or two quarters say little about growth, so it takes a full year to count completely.
  const yearSeen = Math.min(1, (bank.quarters.length - 1) / 4)
  const excitement = Math.min(1, Math.max(-0.6, (loanGrowth - NORMAL_LOAN_GROWTH) * 0.09)) * yearSeen

  const shownProfit = (i: number) => ordinaryBankProfit(bank, i) * 0.7 + bank.quarters[i].profit * 0.3

  // Investors look ahead. If the last half-year beat the same months a year earlier,
  // they expect more of the same, so the price moves before the results do.
  let direction = 0
  if (bank.quarters.length >= 6) {
    const change = yearlyReturn(bank, shownProfit, 0, 2) - yearlyReturn(bank, shownProfit, 4, 2)
    const trust = Math.min(1, (bank.quarters.length - 5) / 4) // it takes time to believe in a direction
    direction = Math.min(2, Math.max(-2, change * LOOK_AHEAD)) * trust
  }
  return worthOf(
    ownMoney(bank) / bank.shares, yearlyReturn(bank, shownProfit) + excitement + direction, interestRate,
  )
}
