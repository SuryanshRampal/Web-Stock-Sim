// When each company pays its dividend, and how much of it.
//
// A company decides its dividend for the whole year on 31 March, and pays it during the
// next twelve months, as real ones do: banks and big groups once, IT companies twice, and
// oil producers three times. The two medicine companies have habits of their own.
//
// A dividend isn't free money. The money leaves the company, so the share price falls by
// about the same amount that day. Buying a share just to collect one gains nothing.

import { DAYS_PER_QUARTER } from './calendar.ts'
import type { Kind } from './company.ts'

// "quarter" 0 is April to June, and "day" is the trading day inside that quarter.
const schedules: Record<Kind, { quarter: number; day: number }[]> = {
  bank: [{ quarter: 0, day: 48 }],
  it: [{ quarter: 0, day: 40 }, { quarter: 2, day: 16 }],
  group: [{ quarter: 0, day: 44 }],
  oil: [{ quarter: 1, day: 40 }, { quarter: 2, day: 30 }, { quarter: 3, day: 30 }],
  pharma: [{ quarter: 0, day: 43 }],
}
const ownSchedules: Record<string, { quarter: number; day: number }[]> = {
  SUNOPHARMA: [{ quarter: 1, day: 20 }, { quarter: 3, day: 26 }],
}
const scheduleOf = ({ kind, symbol = '' }: Payer) => ownSchedules[symbol] ?? schedules[kind]

// So that two companies of the same kind don't pay on the same day.
const daysLater: Record<string, number> = { ICIDIBANK: 3, INFX: 5 }

interface Payer {
  kind: Kind
  symbol?: string
  shares: number // crores
  dividends: number[] // rupees per share. The first is paid in the first year, for the year before it.
}

export interface Payment {
  day: number // whoever owned the share at the end of the day before gets the money
  rupees: number // for each share
  year: number // the year it is paid in, counted from 0. It was earned in the year before.
}

// Splits a year's dividend into equal parts, in steps of 25 paise. The last part is
// whatever is left, so the parts always add up.
function payments(payer: Payer, year: number): Payment[] {
  const { symbol = '', dividends } = payer
  const schedule = scheduleOf(payer)
  // Until the next dividend is announced, the best guess is that it will be the same again.
  const total = dividends[Math.min(Math.max(year, 0), dividends.length - 1)]
  const part = Math.floor((total / schedule.length) * 4) / 4
  return schedule.map(({ quarter, day }, i) => ({
    day: (year * 4 + quarter - 1) * DAYS_PER_QUARTER + day + (daysLater[symbol] ?? 0),
    rupees: i < schedule.length - 1 ? part : total - part * (schedule.length - 1),
    year,
  }))
}

// Every payment announced so far, oldest first. Some of them may not have been paid yet.
export const announcedPayments = (payer: Payer): Payment[] =>
  payer.dividends.flatMap((_, year) => payments(payer, year)).filter((payment) => payment.day > 0 && payment.rupees > 0)

// What the company pays to all its shareholders in a quarter, in crores.
export function dividendDue(payer: Payer, index: number): number {
  const position = scheduleOf(payer).findIndex(({ quarter }) => quarter === index % 4)
  return position < 0 ? 0 : Math.round(payments(payer, Math.floor(index / 4))[position].rupees * payer.shares)
}

// How much of the next dividend is already in the share price. It builds up a little every
// day, and is gone on the day the dividend is paid.
export function dividendInPrice(payer: Payer, day: number): number {
  const year = Math.floor(Math.ceil(day / DAYS_PER_QUARTER) / 4)
  const around = [year - 1, year, year + 1].flatMap((y) => payments(payer, y))
  const next = around.findIndex((payment) => payment.day > day)
  const [from, to] = [around[next - 1].day, around[next].day]
  return (around[next].rupees * (day - from)) / (to - from)
}
