// The numbers investing websites show beside a share, such as P/E and dividend yield.
// They use only what has been published, so the player can always be shown them.

import { addUp, ratios } from './bankAccounts.ts'
import { publishedWorth, type Company, type Kind } from './company.ts'
import { addUpIndustry, industryRatios } from './industryAccounts.ts'
import { addUpIt, itRatios } from './itAccounts.ts'
import { addUpOilWork } from './oilCompany.ts'
import { DAYS_PER_YEAR } from './calendar.ts'
import { addUpPharmaWork } from './pharmaCompany.ts'
import { measureBeta } from './shareMarket.ts'
import type { World } from './world.ts'

// The last four quarters added together. It is a full year, whatever the month.
// "strengths" are the numbers that matter most for this kind of company.
export function lastYear(company: Company) {
  if (company.kind === 'bank') {
    const year = addUp(company.quarters.slice(-4), company.quarters.at(-5) ?? company.opening)
    const { margin, badLoans, returnOnEquity } = ratios(year, year.before, company.shares, 1)
    return { profit: year.profit, equity: year.sheet.equity, returnOnEquity, strengths: { kind: company.kind, margin, badLoans } }
  }
  if (company.kind === 'it') {
    const year = addUpIt(company.quarters.slice(-4), company.quarters.at(-5) ?? company.opening)
    const { margin, returnOnEquity } = itRatios(year, year.before, company.shares, 1)
    const before = company.quarters.slice(-8, -4).reduce((total, quarter) => total + quarter.dollarRevenue, 0)
    const growth = (year.dollarRevenue / before - 1) * 100
    return { profit: year.profit, equity: year.sheet.equity, returnOnEquity, strengths: { kind: company.kind, margin, growth } }
  }
  const year = addUpIndustry(company.quarters.slice(-4), company.quarters.at(-5) ?? company.opening)
  const { margin, returnOnEquity, debtToEquity } = industryRatios(year, year.before, company.shares, 1)
  const common = { profit: year.profit, equity: year.sheet.equity, returnOnEquity }
  if (company.kind === 'group') return { ...common, strengths: { kind: company.kind, margin, debtToEquity } }
  if (company.kind === 'pharma') {
    const { research } = addUpPharmaWork(company.work.slice(-4))
    return { ...common, strengths: { kind: company.kind, margin, research: (research / year.revenue) * 100 } }
  }
  const work = addUpOilWork(company.work.slice(-4), 0)
  return { ...common, strengths: { kind: company.kind, margin, yearsLeft: work.reserves / work.pumped } }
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

export function shareRatios({ now, market }: World, symbol: string) {
  const position = now.companies.findIndex((company) => company.symbol === symbol)
  const company = now.companies[position]
  const { prices } = market.shares[position]
  const price = prices.at(-1)!
  const { profit, equity, returnOnEquity, strengths } = lastYear(company)
  const dividend = company.dividends.at(-1)! // the newest one announced
  const lastYearPrices = prices.slice(-DAYS_PER_YEAR - 1)
  return {
    price,
    change: (price / prices.at(-2)! - 1) * 100, // since the day before, in percent
    marketValue: price * company.shares, // crores
    high: Math.max(...lastYearPrices),
    low: Math.min(...lastYearPrices),
    beta: measureBeta(prices, market.index),
    dividend,
    eps: profit / company.shares,
    bookValue: equity / company.shares,
    ...compareWithPrice(price, { profit, equity, dividends: dividend * company.shares, shares: company.shares }),
    returnOnEquity,
    strengths,
    // The oil price matters to these two kinds of company every day.
    oil: company.kind === 'oil' || company.kind === 'group'
      ? { kind: company.kind, price: market.oil.at(-1)!, change: (market.oil.at(-1)! / market.oil.at(-DAYS_PER_YEAR - 1)! - 1) * 100 }
      : null,
  }
}

export type ShareRatios = ReturnType<typeof shareRatios>

// The average of other companies in the same business, to compare with. Bigger ones count
// for more, which is how real sector averages work.
export function otherCompanies({ now, market }: World, kind: Kind) {
  const rate = now.economy.quarters.at(-1)!.interestRate
  // The same market mood and sector mood as the shares the player can buy.
  const mood = (market.index.at(-1)! / market.trend) * Math.exp(market.sectorMoods[kind])
  const others = now.others.filter((company) => company.kind === kind)
  const sum = (amount: (company: Company) => number) => others.reduce((total, company) => total + amount(company), 0)
  const years = new Map(others.map((company) => [company, lastYear(company)]))
  const size = (company: Company) => years.get(company)!.equity
  const average = (pick: (year: ReturnType<typeof lastYear>) => number) =>
    sum((company) => pick(years.get(company)!) * size(company)) / sum(size)
  return {
    ...compareWithPrice(sum((company) => publishedWorth(company, rate) * company.shares) * mood, {
      profit: sum((company) => years.get(company)!.profit),
      equity: sum(size),
      dividends: sum((company) => company.dividends.at(-1)! * company.shares),
      shares: 1, // the first number is already the value of every share
    }),
    returnOnEquity: average((year) => year.returnOnEquity),
    margin: average((year) => year.strengths.margin),
    // Each kind of company has one more number of its own.
    badLoans: average(({ strengths }) => (strengths.kind === 'bank' ? strengths.badLoans : 0)),
    growth: average(({ strengths }) => (strengths.kind === 'it' ? strengths.growth : 0)),
    debtToEquity: average(({ strengths }) => (strengths.kind === 'group' ? strengths.debtToEquity : 0)),
    yearsLeft: average(({ strengths }) => (strengths.kind === 'oil' ? strengths.yearsLeft : 0)),
    research: average(({ strengths }) => (strengths.kind === 'pharma' ? strengths.research : 0)),
  }
}
