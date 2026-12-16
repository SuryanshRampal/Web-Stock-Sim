// Checks that a company's accounts add up. Returns a list of problems, empty if all is well.

import { getYears, type Accounts, type BankState, type Quarter } from '../src/engine/bankAccounts.ts'
import type { Company } from '../src/engine/company.ts'
import { getIndustryYears, sum, type IndustryAccounts, type IndustryQuarter, type IndustryState } from '../src/engine/industryAccounts.ts'
import { getItYears, type ItAccounts, type ItQuarter, type ItState } from '../src/engine/itAccounts.ts'

export function findProblems(company: Company): string[] {
  if (company.kind === 'bank') return findBankProblems(company)
  if (company.kind === 'it') return findItProblems(company)
  return findIndustryProblems(company)
}

export function findBankProblems(accounts: Accounts): string[] {
  const { name: bankName, opening, quarters } = accounts
  const problems: string[] = []
  const same = (what: string, a: number, b: number) => {
    if (a !== b) problems.push(`${bankName}, ${what}: ${a} is not ${b}`)
  }

  const check = (label: string, p: Quarter, before: BankState) => {
    const s = p.sheet
    same(`${label} balance sheet`, s.equity + s.deposits + s.borrowings + s.otherLiabilities,
      s.cashWithRbi + s.withBanks + s.investments + s.loans + s.fixed + s.otherAssets)
    same(`${label} deposits`, s.current + s.savings + s.term, s.deposits)
    same(`${label} profit`,
      p.interestEarned + p.otherIncome - p.interestPaid - p.staff - p.otherCosts - p.depreciation - p.provisions - p.tax, p.profit)
    same(`${label} equity`, before.sheet.equity + p.profit - p.dividendPaid, s.equity)
    same(`${label} bad loans`, before.badLoans + p.badNew - p.badRecovered - p.badWrittenOff, p.badLoans)
    same(`${label} money set aside`, before.setAside + p.badLoanCharge - p.badWrittenOff, p.setAside)
    const cashFlow = Object.values(p.cash).reduce((total, value) => total + value, 0)
    same(`${label} cash flow`, p.cashStart + cashFlow, p.cashEnd)
    // Everything a bank holds must be a whole number above zero. Profit can be negative in a bad quarter.
    for (const [name, value] of Object.entries({ ...s, badLoans: p.badLoans, setAside: p.setAside, otherCosts: p.otherCosts })) {
      if (!Number.isInteger(value) || value <= 0) problems.push(`${bankName}, ${label} ${name} looks wrong: ${value}`)
    }
  }

  quarters.forEach((quarter, i) => check(`quarter ${i + 1}`, quarter, i === 0 ? opening : quarters[i - 1]))
  getYears(accounts).forEach((year, i) => {
    check(`year ${i + 1}`, year, year.before)
    same(`year ${i + 1} profit from its quarters`,
      quarters.slice(i * 4, i * 4 + 4).reduce((total, quarter) => total + quarter.profit, 0), year.profit)
  })
  return problems
}

export function findItProblems(accounts: ItAccounts): string[] {
  const { name: companyName, opening, quarters } = accounts
  const problems: string[] = []
  const same = (what: string, a: number, b: number) => {
    if (a !== b) problems.push(`${companyName}, ${what}: ${a} is not ${b}`)
  }

  const check = (label: string, p: ItQuarter, before: ItState) => {
    const s = p.sheet
    same(`${label} balance sheet`, s.equity + s.owedToOthers + s.paidInAdvance + s.otherLiabilities,
      s.cash + s.investments + s.billed + s.unbilled + s.fixed + s.otherAssets)
    same(`${label} profit`,
      p.revenue + p.interest + p.oneOff - p.staff - p.subcontractors - p.otherCosts - p.depreciation - p.unpaidCharge - p.tax, p.profit)
    same(`${label} equity`, before.sheet.equity + p.profit - p.dividendPaid, s.equity)
    same(`${label} order book`, before.orderBook + p.newDeals - p.cancelled - p.dollarRevenue, p.orderBook)
    same(`${label} people`, before.people + p.joined - p.left, p.people)
    same(`${label} cash flow`, p.cashStart + Object.values(p.cash).reduce((total, value) => total + value, 0), p.cashEnd)
    const held = { ...s, orderBook: p.orderBook, people: p.people, otherCosts: p.otherCosts, staff: p.staff, newDeals: p.newDeals }
    for (const [name, value] of Object.entries(held)) {
      if (!Number.isInteger(value) || value <= 0) problems.push(`${companyName}, ${label} ${name} looks wrong: ${value}`)
    }
    if (p.joined < 0) problems.push(`${companyName}, ${label}: ${p.joined} people joined`)
  }

  quarters.forEach((quarter, i) => check(`quarter ${i + 1}`, quarter, i === 0 ? opening : quarters[i - 1]))
  getItYears(accounts).forEach((year, i) => check(`year ${i + 1}`, year, year.before))
  return problems
}

export function findIndustryProblems(accounts: IndustryAccounts): string[] {
  const { name: companyName, opening, quarters } = accounts
  const problems: string[] = []
  const same = (what: string, a: number, b: number) => {
    if (a !== b) problems.push(`${companyName}, ${what}: ${a} is not ${b}`)
  }

  const check = (label: string, p: IndustryQuarter, before: IndustryState) => {
    const s = p.sheet
    same(`${label} balance sheet`, s.equity + s.debt + s.suppliers + s.otherLiabilities,
      s.cash + s.investments + s.customers + s.stock + s.plant + s.projects + s.otherAssets)
    same(`${label} profit`,
      sum(p.income) - sum(p.costs) - p.lost - p.depreciation - p.interest + p.savingsIncome + p.oneOff - p.tax, p.profit)
    same(`${label} equity`, before.sheet.equity + p.profit - p.dividendPaid, s.equity)
    same(`${label} equipment`, before.sheet.plant + p.finished - p.depreciation, s.plant)
    same(`${label} projects`, before.sheet.projects + p.spending + p.interestToProjects - p.finished - p.lost, s.projects)
    same(`${label} cash flow`, p.cashStart + Object.values(p.cash).reduce((total, value) => total + value, 0), p.cashEnd)
    const { reserves: _, ...held } = s
    for (const [name, value] of Object.entries({ ...held, ...p.income })) {
      if (!Number.isInteger(value) || value <= 0) problems.push(`${companyName}, ${label} ${name} looks wrong: ${value}`)
    }
    for (const [name, value] of Object.entries({ ...p.costs, lost: p.lost, finished: p.finished })) {
      if (!Number.isInteger(value) || value < 0) problems.push(`${companyName}, ${label} ${name} looks wrong: ${value}`)
    }
  }

  quarters.forEach((quarter, i) => check(`quarter ${i + 1}`, quarter, i === 0 ? opening : quarters[i - 1]))
  getIndustryYears(accounts).forEach((year, i) => check(`year ${i + 1}`, year, year.before))
  return problems
}
