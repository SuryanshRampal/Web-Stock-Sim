// Checks that a bank's accounts add up. Returns a list of problems, empty if all is well.
import { getYears, type Accounts, type BankState, type Quarter } from '../src/engine/bankAccounts.ts'

export function findProblems(accounts: Accounts): string[] {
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
