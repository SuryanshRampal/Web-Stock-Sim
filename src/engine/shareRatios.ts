// The numbers investing websites show beside a share, such as P/E and dividend yield.
// They use only what has been published, so the player can always be shown them.

import type { Bank } from './bank.ts'
import { addUp, ratios } from './bankAccounts.ts'
import { DAYS_PER_YEAR, measureBeta } from './shareMarket.ts'
import { publishedWorth } from './shareValue.ts'
import type { World } from './world.ts'

// The last four quarters added together. It is a full year, whatever the month.
export function lastYear(bank: Bank) {
  return addUp(bank.quarters.slice(-4), bank.quarters.at(-5) ?? bank.opening)
}

// What you pay for a share, next to what you get for it.
function compareWithPrice(price: number, year: { profit: number; equity: number; dividends: number; shares: number }) {
  const marketValue = price * year.shares
  return {
    priceToEarnings: year.profit > 0 ? marketValue / year.profit : null, // means nothing after a loss
    priceToBook: marketValue / year.equity,
    dividendYield: (year.dividends / marketValue) * 100,
  }
}

// Pass the price on the trading desk while a round is being played. Otherwise it uses the
// last closing price.
export function shareRatios({ now, market }: World, symbol: string, livePrice?: number) {
  const position = now.banks.findIndex((bank) => bank.symbol === symbol)
  const bank = now.banks[position]
  const { prices } = market.shares[position]
  const price = livePrice ?? prices.at(-1)!
  const year = lastYear(bank)
  const dividend = bank.dividends.at(-1)! // the newest one announced
  const lastYearPrices = [...prices.slice(-DAYS_PER_YEAR), price]
  const before = livePrice ? prices.at(-1)! : prices.at(-2)!
  return {
    price,
    change: (price / before - 1) * 100, // since the last close before this price, in percent
    marketValue: price * bank.shares, // crores
    high: Math.max(...lastYearPrices),
    low: Math.min(...lastYearPrices),
    beta: measureBeta(prices, market.index),
    dividend,
    ...compareWithPrice(price, {
      profit: year.profit, equity: year.sheet.equity, dividends: dividend * bank.shares, shares: bank.shares,
    }),
    ...ratios(year, year.before, bank.shares, 1),
  }
}

export type ShareRatios = ReturnType<typeof shareRatios>

// The average of the other banks on the market, to compare with. Bigger banks count
// for more, which is how real sector averages work.
export function otherBanks({ now, market }: World) {
  const rate = now.economy.quarters.at(-1)!.interestRate
  const mood = market.index.at(-1)! / market.trend
  const sum = (amount: (bank: Bank) => number) => now.others.reduce((total, bank) => total + amount(bank), 0)
  // Each ratio is weighted by the bank's loans.
  const loans = (bank: Bank) => bank.quarters.at(-1)!.grossLoans
  const average = (pick: (ratio: ReturnType<typeof ratios>) => number) =>
    sum((bank) => {
      const year = lastYear(bank)
      return pick(ratios(year, year.before, bank.shares, 1)) * loans(bank)
    }) / sum(loans)
  return {
    ...compareWithPrice(sum((bank) => publishedWorth(bank, rate) * bank.shares) * mood, {
      profit: sum((bank) => lastYear(bank).profit),
      equity: sum((bank) => bank.quarters.at(-1)!.sheet.equity),
      dividends: sum((bank) => bank.dividends.at(-1)! * bank.shares),
      shares: 1, // the first number is already the value of every share
    }),
    returnOnEquity: average((ratio) => ratio.returnOnEquity),
    margin: average((ratio) => ratio.margin),
    badLoans: average((ratio) => ratio.badLoans),
  }
}
