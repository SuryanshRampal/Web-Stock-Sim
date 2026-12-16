// Works out the accounts of a company that owns a lot of equipment, such as oil wells,
// refineries or shops, one quarter at a time.
//
// It is given what the company sold, what that cost and how much it spent on building.
// Everything else is calculated, and each quarter starts where the last one ended.
// Amounts are whole crores of rupees, so every total adds up exactly.

export type Lines = Record<string, number> // an amount for each line of the accounts, in crores

export interface IndustryAssumptions {
  income: Lines // what was sold, by business
  costs: Lines // running costs, without depreciation and interest
  lost: number // money spent on projects that came to nothing
  oneOffGain: number
  wearRate: number // percent of the equipment that wears out in a quarter
  spending: number // on new equipment and projects
  finished: number // projects that were finished, and now count as equipment
  customerDays: number // how many days of sales customers still owe
  stockDays: number // how many days of sales are waiting in stock
  supplierDays: number // how many days of sales are still owed to suppliers
  borrowed: number // new loans, less loans paid back
  debtRate: number // percent per year
  interestToProjects: number // percent of the interest that is added to the cost of projects
  savingsRate: number // earned on savings, percent per year
}

// What the company holds at the end of a quarter.
export interface IndustryState {
  sheet: ReturnType<typeof balanceSheet>
}

// A company's books: where it started, and every quarter since.
export interface IndustryAccounts {
  name: string
  shares: number // crores
  dividends: number[] // rupees per share. The first was paid in the first year, for the year before it.
  opening: IndustryState
  quarters: IndustryQuarter[]
}

export type IndustryQuarter = ReturnType<typeof runIndustryQuarter>

const round = Math.round
const TAX = 25.17
const DAYS = 91 // in a quarter
export const sum = (lines: Lines) => Object.values(lines).reduce((total, amount) => total + amount, 0)

function balanceSheet(b: {
  revenue: number; customerDays: number; stockDays: number; supplierDays: number
  plant: number; projects: number; debt: number; equity: number; shareCapital: number
}) {
  const days = (count: number) => round((b.revenue * count) / DAYS)
  const suppliers = days(b.supplierDays)
  const otherLiabilities = round(b.revenue * 0.3)
  const total = b.equity + b.debt + suppliers + otherLiabilities

  const customers = days(b.customerDays)
  const stock = days(b.stockDays)
  const otherAssets = round(b.revenue * 0.2)
  // Whatever is left is the company's savings. Some is kept ready, and the rest is invested.
  const savings = total - customers - stock - otherAssets - b.plant - b.projects
  const cash = round(savings * 0.3)
  return {
    shareCapital: b.shareCapital, reserves: b.equity - b.shareCapital, equity: b.equity,
    debt: b.debt, suppliers, otherLiabilities, total,
    cash, investments: savings - cash, customers, stock, plant: b.plant, projects: b.projects, otherAssets,
  }
}

// The next quarter, worked out from the last one. The dividend is in crores.
export function runIndustryQuarter(a: IndustryAssumptions, before: IndustryState, dividendPaid: number) {
  const was = before.sheet
  const { income, costs, lost, oneOffGain: oneOff, finished, borrowed } = a

  const revenue = sum(income)
  const depreciation = round((was.plant * a.wearRate) / 100)
  const operatingProfit = revenue - sum(costs) - lost - depreciation

  // Interest on money borrowed for an unfinished project is added to the project's cost.
  // It is still paid, but it doesn't lower the profit yet.
  const allInterest = round((was.debt * a.debtRate) / 400)
  const interestToProjects = round((allInterest * a.interestToProjects) / 100)
  const interest = allInterest - interestToProjects

  const savingsIncome = round(((was.cash + was.investments) * a.savingsRate) / 400)
  const beforeTax = operatingProfit - interest + savingsIncome + oneOff
  const tax = round((beforeTax * TAX) / 100)
  const profit = beforeTax - tax

  const sheet = balanceSheet({
    revenue, customerDays: a.customerDays, stockDays: a.stockDays, supplierDays: a.supplierDays,
    plant: was.plant + finished - depreciation,
    projects: was.projects + a.spending + interestToProjects - finished - lost,
    debt: was.debt + borrowed, equity: was.equity + profit - dividendPaid, shareCapital: was.shareCapital,
  })

  // Cash flow, from the changes between the two balance sheets.
  const cash = {
    beforeTax, depreciation, lost,
    customers: was.customers - sheet.customers,
    stock: was.stock - sheet.stock,
    otherChanges: sheet.suppliers + sheet.otherLiabilities - was.suppliers - was.otherLiabilities - (sheet.otherAssets - was.otherAssets),
    taxPaid: -tax,
    spending: -a.spending - interestToProjects,
    moreInvestments: was.investments - sheet.investments,
    borrowed,
    dividendPaid: -dividendPaid,
  }

  return {
    income, costs, revenue, lost, depreciation, operatingProfit, interest, interestToProjects,
    savingsIncome, oneOff, beforeTax, tax, profit, spending: a.spending, finished,
    sheet, cash, cashStart: was.cash, cashEnd: sheet.cash, dividendPaid,
  }
}

export const openIndustryAccounts = (o: Parameters<typeof balanceSheet>[0]): IndustryState => ({ sheet: balanceSheet(o) })

// Every full year so far, oldest first.
export function getIndustryYears({ opening, quarters }: IndustryAccounts): IndustryYear[] {
  return Array.from({ length: Math.floor(quarters.length / 4) }, (_, y) =>
    addUpIndustry(quarters.slice(y * 4, y * 4 + 4), y === 0 ? opening : quarters[y * 4 - 1]))
}

const addLines = (all: Lines[]): Lines =>
  Object.fromEntries(Object.keys(all[0]).map((name) => [name, all.reduce((total, lines) => total + lines[name], 0)]))

// Adds four quarters into a year. Amounts held at a date, like debt, come from the last one.
const summed = [
  'revenue', 'lost', 'depreciation', 'operatingProfit', 'interest', 'interestToProjects', 'savingsIncome', 'oneOff',
  'beforeTax', 'tax', 'profit', 'spending', 'finished', 'dividendPaid',
] as const

export function addUpIndustry(four: IndustryQuarter[], before: IndustryState) {
  const year = {
    ...four[3], before, cashStart: four[0].cashStart,
    income: addLines(four.map((quarter) => quarter.income)),
    costs: addLines(four.map((quarter) => quarter.costs)),
    cash: addLines(four.map((quarter) => quarter.cash)) as IndustryQuarter['cash'],
  }
  for (const key of summed) year[key] = four.reduce((total, quarter) => total + quarter[key], 0)
  return year
}

export type IndustryYear = ReturnType<typeof addUpIndustry>

// Ratios are always worked out from the accounts. "perYear" is 4 for one quarter.
export function industryRatios(period: IndustryQuarter, before: IndustryState, shares: number, perYear: 1 | 4) {
  const percent = (part: number, whole: number) => (part / whole) * 100
  const { sheet, revenue } = period
  const days = (amount: number) => (amount / (revenue * perYear)) * DAYS * 4
  const earned = (period.operatingProfit + period.depreciation + period.lost) * perYear // before wear and tear, in a year
  return {
    eps: period.profit / shares,
    bookValue: sheet.equity / shares,
    margin: percent(period.operatingProfit, revenue),
    netMargin: percent(period.profit, revenue),
    returnOnEquity: percent(period.profit * perYear, (before.sheet.equity + sheet.equity) / 2),
    debtToEquity: percent(sheet.debt, sheet.equity),
    debtYears: sheet.debt / earned, // how many years of earnings it would take to pay back every loan
    interestCover: (period.operatingProfit + period.savingsIncome) / (period.interest + period.interestToProjects),
    stockDays: days(sheet.stock),
    spendingShare: percent(period.spending * perYear, earned),
  }
}
