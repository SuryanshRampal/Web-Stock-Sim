// Works out a bank's accounts, one quarter at a time.
//
// It is given a few assumptions, such as how fast loans grow and how many go bad.
// Everything else is calculated from them, and each quarter starts where the last
// one ended. All amounts are whole crores of rupees, so every total adds up exactly.

export interface Assumptions {
  loanGrowth: number // all rates are percent per year, unless they say otherwise
  unsecuredShare: number // personal loans and cards, as a percent of all loans
  loanYield: number
  depositCost: number
  lowCostShare: number // current and savings accounts, percent of deposits
  loansToDeposits: number
  fees: number // percent of assets
  costToIncome: number // running costs as a percent of income, without one-offs
  newBadLoans: number // percent of loans turning bad
  recovered: number // percent of bad loans paid back, per year
  writtenOff: number // percent of bad loans given up on, per year
  cover: number // money set aside, as a percent of bad loans
  oneOffGain?: number // crores
  bondYield?: number
  borrowingCost?: number
}

// A bank's books: where it started, and every quarter since.
export interface Accounts {
  name: string
  shares: number // crores
  dividends: number[] // rupees per share. The first was paid in the first year, for the year before it.
  opening: BankState
  quarters: Quarter[]
}

export type Quarter = ReturnType<typeof runQuarter>

const round = Math.round
const TAX = 25.17
const STANDARD_COVER = 0.4 // percent set aside on every new healthy loan

// The balance sheet, built from a few main numbers so that it always balances.
function balanceSheet(b: {
  grossLoans: number; setAside: number; standardCover: number; equity: number; borrowings: number; fixed: number
  shareCapital: number; loansToDeposits: number; lowCostShare: number
}) {
  const deposits = round((b.grossLoans / b.loansToDeposits) * 100)
  const lowCost = round((deposits * b.lowCostShare) / 100)
  const current = round(lowCost * 0.29)
  const otherLiabilities = round(deposits * 0.032) + b.standardCover
  const total = b.equity + deposits + b.borrowings + otherLiabilities

  const loans = b.grossLoans - b.setAside
  const cashWithRbi = round(deposits * 0.052)
  const otherAssets = round(total * 0.028)
  const withBanks = round(total * 0.019)
  // Whatever is left after lending is kept in government bonds and similar.
  const investments = total - loans - cashWithRbi - withBanks - b.fixed - otherAssets
  return {
    shareCapital: b.shareCapital, reserves: b.equity - b.shareCapital, equity: b.equity,
    current, savings: lowCost - current, term: deposits - lowCost, deposits,
    borrowings: b.borrowings, otherLiabilities, total,
    cashWithRbi, withBanks, investments, loans, fixed: b.fixed, otherAssets,
  }
}

// The next quarter, worked out from the last one. The dividend is in crores.
export function runQuarter(a: Assumptions, before: BankState, dividendPaid: number) {
  const perQuarter = (value: number, rate: number) => round((value * rate) / 400)

  // Loans and the ones that go bad.
  const grossLoans = round(before.grossLoans * (1 + a.loanGrowth / 400))
  const badNew = perQuarter(before.grossLoans, a.newBadLoans)
  const badRecovered = perQuarter(before.badLoans, a.recovered)
  const badWrittenOff = perQuarter(before.badLoans, a.writtenOff)
  const badLoans = before.badLoans + badNew - badRecovered - badWrittenOff

  // Money set aside: enough to reach the target cover after using some on write-offs.
  const setAside = round((badLoans * a.cover) / 100)
  const badLoanCharge = setAside - before.setAside + badWrittenOff
  const standardCharge = round(((grossLoans - before.grossLoans) * STANDARD_COVER) / 100)
  const standardCover = before.standardCover + standardCharge
  const provisions = badLoanCharge + standardCharge

  const borrowings = round(before.borrowings * 1.018)
  const depreciation = round(before.sheet.fixed * 0.035)
  const bought = round(before.sheet.fixed * 0.052)
  const fixed = before.sheet.fixed + bought - depreciation

  // Income. Interest is earned on what the bank held during the quarter.
  const averageLoans = (before.grossLoans + grossLoans) / 2
  const growth = averageLoans / before.grossLoans
  const interestLoans = perQuarter(averageLoans, a.loanYield)
  const interestBonds = perQuarter(before.sheet.investments * growth, a.bondYield ?? 7.05)
  const interestOther = perQuarter(before.sheet.cashWithRbi + before.sheet.withBanks, 1.6)
  const interestEarned = interestLoans + interestBonds + interestOther
  const interestDeposits = perQuarter(before.sheet.deposits * growth, a.depositCost)
  const interestBorrowings = perQuarter(before.borrowings, a.borrowingCost ?? 7.4)
  const interestPaid = interestDeposits + interestBorrowings
  const netInterest = interestEarned - interestPaid
  const fees = perQuarter(before.sheet.total * growth, a.fees)
  const trading = perQuarter(before.sheet.investments, 0.45)
  const oneOff = a.oneOffGain ?? 0
  const otherIncome = fees + trading + oneOff

  const staff = round(((netInterest + fees + trading) * a.costToIncome * 0.41) / 100)
  const otherCosts = round(((netInterest + fees + trading) * a.costToIncome * 0.59) / 100) - depreciation
  const costs = staff + otherCosts + depreciation
  const beforeProvisions = netInterest + otherIncome - costs
  const beforeTax = beforeProvisions - provisions
  const tax = round((beforeTax * TAX) / 100)
  const profit = beforeTax - tax

  const equity = before.sheet.equity + profit - dividendPaid

  const sheet = balanceSheet({
    grossLoans, setAside, standardCover, equity, borrowings, fixed,
    shareCapital: before.sheet.shareCapital, loansToDeposits: a.loansToDeposits, lowCostShare: a.lowCostShare,
  })

  // Cash flow, from the changes between the two balance sheets.
  const was = before.sheet
  const cash = {
    beforeTax, depreciation, provisions,
    moreLoans: -(sheet.loans - was.loans) - badLoanCharge,
    moreInvestments: -(sheet.investments - was.investments),
    moreDeposits: sheet.deposits - was.deposits,
    otherChanges:
      sheet.otherLiabilities - was.otherLiabilities - standardCharge - (sheet.otherAssets - was.otherAssets),
    taxPaid: -tax,
    bought: -bought,
    moreBorrowings: borrowings - before.borrowings,
    dividendPaid: -dividendPaid,
  }
  const cashStart = was.cashWithRbi + was.withBanks
  const cashEnd = sheet.cashWithRbi + sheet.withBanks

  // Capital is compared with loans weighted by risk. Unsecured loans count for more.
  const unsecured = round((grossLoans * a.unsecuredShare) / 100)
  const riskWeighted = round((grossLoans - unsecured) * 0.7 + unsecured * 1.25 + sheet.total * 0.06)
  const coreCapital = round(equity * 0.965)
  const extraCapital = round(riskWeighted * 0.013) + standardCover

  return {
    interestLoans, interestBonds, interestOther, interestEarned,
    interestDeposits, interestBorrowings, interestPaid, netInterest,
    fees, trading, oneOff, otherIncome, staff, otherCosts, depreciation, costs,
    beforeProvisions, badLoanCharge, standardCharge, provisions, beforeTax, tax, profit,
    grossLoans, unsecured, badNew, badRecovered, badWrittenOff, badLoans, setAside, standardCover,
    riskWeighted, coreCapital, extraCapital, borrowings, sheet, cash, cashStart, cashEnd, dividendPaid,
  }
}

// What a bank holds at the end of a quarter.
export interface BankState {
  grossLoans: number; badLoans: number; setAside: number; standardCover: number; borrowings: number
  sheet: ReturnType<typeof balanceSheet>
}

export function openAccounts(o: {
  loans: number; badLoans: number; setAside: number; equity: number; borrowings: number; fixed: number
  shareCapital: number; loansToDeposits: number; lowCostShare: number
}): BankState {
  const standardCover = round((o.loans * STANDARD_COVER) / 100)
  return {
    grossLoans: o.loans, badLoans: o.badLoans, setAside: o.setAside, standardCover, borrowings: o.borrowings,
    sheet: balanceSheet({ ...o, grossLoans: o.loans, standardCover }),
  }
}

// Dividends are paid once a year, in the second quarter. Returns crores.
export function dividendDue(accounts: Pick<Accounts, 'shares' | 'dividends'>, index: number): number {
  return index % 4 === 1 ? round(accounts.dividends[Math.floor(index / 4)] * accounts.shares) : 0
}

// Every full year so far, oldest first.
export function getYears({ opening, quarters }: Accounts): Year[] {
  const count = Math.floor(quarters.length / 4)
  return Array.from({ length: count }, (_, y) =>
    addUp(quarters.slice(y * 4, y * 4 + 4), y === 0 ? opening : quarters[y * 4 - 1]))
}

// Adds four quarters into a year. Amounts earned or spent are summed. Amounts held
// at a date, like loans and deposits, are taken from the last quarter.
const summed = [
  'interestLoans', 'interestBonds', 'interestOther', 'interestEarned', 'interestDeposits',
  'interestBorrowings', 'interestPaid', 'netInterest', 'fees', 'trading', 'oneOff', 'otherIncome', 'staff',
  'otherCosts', 'depreciation', 'costs', 'beforeProvisions', 'badLoanCharge', 'standardCharge', 'provisions',
  'beforeTax', 'tax', 'profit', 'badNew', 'badRecovered', 'badWrittenOff', 'dividendPaid',
] as const

export function addUp(four: Quarter[], before: BankState) {
  const last = four[3]
  const year = { ...last, cash: { ...last.cash }, cashStart: four[0].cashStart, before }
  for (const key of summed) year[key] = four.reduce((total, quarter) => total + quarter[key], 0)
  for (const key of Object.keys(last.cash) as (keyof Quarter['cash'])[]) {
    year.cash[key] = four.reduce((total, quarter) => total + quarter.cash[key], 0)
  }
  return year
}

export type Year = ReturnType<typeof addUp>

// Ratios are always worked out from the accounts. "perYear" is 4 for one quarter.
export function ratios(period: Quarter, before: BankState, shares: number, perYear: 1 | 4) {
  const average = (from: number, to: number) => (from + to) / 2
  const earning = (sheet: BankState['sheet']) => sheet.loans + sheet.investments + sheet.cashWithRbi + sheet.withBanks
  const percent = (part: number, whole: number) => (part / whole) * 100
  return {
    eps: period.profit / shares,
    bookValue: period.sheet.equity / shares,
    margin: percent(period.netInterest * perYear, average(earning(before.sheet), earning(period.sheet))),
    returnOnAssets: percent(period.profit * perYear, average(before.sheet.total, period.sheet.total)),
    returnOnEquity: percent(period.profit * perYear, average(before.sheet.equity, period.sheet.equity)),
    costToIncome: percent(period.costs, period.netInterest + period.otherIncome),
    badLoans: percent(period.badLoans, period.grossLoans),
    netBadLoans: percent(period.badLoans - period.setAside, period.sheet.loans),
    cover: percent(period.setAside, period.badLoans),
    newBadLoans: percent(period.badNew * perYear, average(before.grossLoans, period.grossLoans)),
    lowCost: percent(period.sheet.current + period.sheet.savings, period.sheet.deposits),
    loansToDeposits: percent(period.sheet.loans, period.sheet.deposits),
    unsecured: percent(period.unsecured, period.grossLoans),
    coreCapital: percent(period.coreCapital, period.riskWeighted),
    totalCapital: percent(period.coreCapital + period.extraCapital, period.riskWeighted),
  }
}
