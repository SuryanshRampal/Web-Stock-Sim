// Works out an IT company's accounts, one quarter at a time.
//
// It is given a few assumptions, such as how much work was done and how many people did
// it. Everything else is calculated from them, and each quarter starts where the last one
// ended. Amounts are whole crores of rupees, or whole millions of dollars for the work
// itself, so every total adds up exactly.

export interface ItAssumptions {
  rupee: number // rupees for one dollar, on average in the quarter
  dollarRevenue: number // millions of dollars of work done
  newDeals: number // millions of dollars of new work that clients signed up for
  cancelled: number // millions of dollars of agreed work that clients dropped
  people: number // at the end of the quarter
  left: number // people who left during the quarter
  pay: number // lakhs of rupees for each person in the quarter
  subcontractors: number // percent of revenue
  otherCosts: number // percent of revenue
  unpaidCharge: number // crores set aside for work clients may not pay for
  billDays: number // how many days of revenue clients have been billed for, but not paid
  unbilledDays: number // how many days of revenue haven't been billed yet
  busy: number // percent of people working for a client
  biggestClient: number // percent of revenue
  topTen: number // percent of revenue from the ten biggest clients
  interestRate: number // earned on savings, percent per year
  oneOffGain: number // crores
}

// What the company holds at the end of a quarter.
export interface ItState {
  orderBook: number // millions of dollars of agreed work that hasn't been done yet
  people: number
  sheet: ReturnType<typeof balanceSheet>
}

// A company's books: where it started, and every quarter since.
export interface ItAccounts {
  name: string
  shares: number // crores
  dividends: number[] // rupees per share. The first was paid in the first year, for the year before it.
  opening: ItState
  quarters: ItQuarter[]
}

export type ItQuarter = ReturnType<typeof runItQuarter>

const round = Math.round
const TAX = 25.17
const DAYS = 91 // in a quarter

function balanceSheet(b: {
  revenue: number; costs: number; billDays: number; unbilledDays: number; fixed: number; equity: number; shareCapital: number
}) {
  const owedToOthers = round(b.costs * 0.14)
  const paidInAdvance = round(b.revenue * 0.07)
  const otherLiabilities = round(b.revenue * 0.16)
  const total = b.equity + owedToOthers + paidInAdvance + otherLiabilities

  const billed = round((b.revenue * b.billDays) / DAYS)
  const unbilled = round((b.revenue * b.unbilledDays) / DAYS)
  const otherAssets = round(b.revenue * 0.22)
  // Whatever is left is the company's savings. Some is kept ready, and the rest is invested.
  const savings = total - billed - unbilled - otherAssets - b.fixed
  const cash = round(savings * 0.35)
  return {
    shareCapital: b.shareCapital, reserves: b.equity - b.shareCapital, equity: b.equity,
    owedToOthers, paidInAdvance, otherLiabilities, total,
    cash, investments: savings - cash, billed, unbilled, fixed: b.fixed, otherAssets,
  }
}

// The next quarter, worked out from the last one. The dividend is in crores.
export function runItQuarter(a: ItAssumptions, before: ItState, dividendPaid: number) {
  const part = (percent: number) => round((revenue * percent) / 100)

  // The work. Deals fill the order book, and work done empties it.
  const { dollarRevenue, newDeals, cancelled, people, left, busy } = a
  const orderBook = before.orderBook + newDeals - cancelled - dollarRevenue
  const joined = people - before.people + left
  const revenue = round((dollarRevenue * a.rupee) / 10) // a million dollars at 80 rupees is 8 crore

  const staff = round((((before.people + people) / 2) * a.pay) / 100)
  const subcontractors = part(a.subcontractors)
  const depreciation = round(before.sheet.fixed * 0.04)
  const otherCosts = part(a.otherCosts) - depreciation
  const { unpaidCharge, oneOffGain: oneOff } = a
  const costs = staff + subcontractors + otherCosts + depreciation + unpaidCharge
  const operatingProfit = revenue - costs

  const interest = round(((before.sheet.cash + before.sheet.investments) * a.interestRate) / 400)
  const otherIncome = interest + oneOff
  const beforeTax = operatingProfit + otherIncome
  const tax = round((beforeTax * TAX) / 100)
  const profit = beforeTax - tax

  const was = before.sheet
  const bought = round(was.fixed * 0.054)
  const sheet = balanceSheet({
    revenue, costs, billDays: a.billDays, unbilledDays: a.unbilledDays, fixed: was.fixed + bought - depreciation,
    equity: was.equity + profit - dividendPaid, shareCapital: was.shareCapital,
  })

  // Cash flow, from the changes between the two balance sheets.
  const liabilities = (s: typeof was) => s.owedToOthers + s.paidInAdvance + s.otherLiabilities
  const cash = {
    beforeTax, depreciation, unpaidCharge,
    owedByClients: was.billed + was.unbilled - sheet.billed - sheet.unbilled - unpaidCharge,
    otherChanges: liabilities(sheet) - liabilities(was) - (sheet.otherAssets - was.otherAssets),
    taxPaid: -tax,
    bought: -bought,
    moreInvestments: was.investments - sheet.investments,
    dividendPaid: -dividendPaid,
  }

  return {
    dollarRevenue, newDeals, cancelled, orderBook, people, joined, left, busy,
    biggestClient: part(a.biggestClient), topTen: part(a.topTen),
    revenue, staff, subcontractors, otherCosts, depreciation, unpaidCharge, costs, operatingProfit,
    interest, oneOff, otherIncome, beforeTax, tax, profit,
    sheet, cash, cashStart: was.cash, cashEnd: sheet.cash, dividendPaid,
  }
}

export function openItAccounts(o: {
  orderBook: number; people: number; revenue: number; costs: number; billDays: number; unbilledDays: number
  fixed: number; equity: number; shareCapital: number
}): ItState {
  return { orderBook: o.orderBook, people: o.people, sheet: balanceSheet(o) }
}

// Every full year so far, oldest first.
export function getItYears({ opening, quarters }: ItAccounts): ItYear[] {
  const count = Math.floor(quarters.length / 4)
  return Array.from({ length: count }, (_, y) =>
    addUpIt(quarters.slice(y * 4, y * 4 + 4), y === 0 ? opening : quarters[y * 4 - 1]))
}

// Adds four quarters into a year. Amounts earned or spent are summed. Amounts held at a
// date, like the order book, are taken from the last quarter.
const summed = [
  'dollarRevenue', 'newDeals', 'cancelled', 'joined', 'left', 'biggestClient', 'topTen', 'revenue', 'staff',
  'subcontractors', 'otherCosts', 'depreciation', 'unpaidCharge', 'costs', 'operatingProfit', 'interest', 'oneOff',
  'otherIncome', 'beforeTax', 'tax', 'profit', 'dividendPaid',
] as const

export function addUpIt(four: ItQuarter[], before: ItState) {
  const last = four[3]
  const year = { ...last, cash: { ...last.cash }, cashStart: four[0].cashStart, before }
  for (const key of summed) year[key] = four.reduce((total, quarter) => total + quarter[key], 0)
  for (const key of Object.keys(last.cash) as (keyof ItQuarter['cash'])[]) {
    year.cash[key] = four.reduce((total, quarter) => total + quarter.cash[key], 0)
  }
  year.busy = four.reduce((total, quarter) => total + quarter.busy, 0) / 4
  return year
}

export type ItYear = ReturnType<typeof addUpIt>

// Ratios are always worked out from the accounts. "perYear" is 4 for one quarter.
export function itRatios(period: ItQuarter, before: ItState, shares: number, perYear: 1 | 4) {
  const average = (from: number, to: number) => (from + to) / 2
  const percent = (part: number, whole: number) => (part / whole) * 100
  // How many days of work the amount stands for. The last quarter is the best guide, and
  // in a full year that is about a quarter of the revenue.
  const days = (amount: number) => (amount / (period.revenue * perYear)) * DAYS * 4
  return {
    eps: period.profit / shares,
    bookValue: period.sheet.equity / shares,
    margin: percent(period.operatingProfit, period.revenue),
    netMargin: percent(period.profit, period.revenue),
    returnOnEquity: percent(period.profit * perYear, average(before.sheet.equity, period.sheet.equity)),
    staffCost: percent(period.staff, period.revenue),
    dealsWon: period.newDeals / period.dollarRevenue, // for every dollar of work done
    orderYears: period.orderBook / (period.dollarRevenue * perYear),
    leaving: percent(period.left * perYear, average(before.people, period.people)),
    busy: period.busy,
    biggestClient: percent(period.biggestClient, period.revenue),
    topTen: percent(period.topTen, period.revenue),
    billDays: days(period.sheet.billed),
    unbilledDays: days(period.sheet.unbilled),
  }
}
