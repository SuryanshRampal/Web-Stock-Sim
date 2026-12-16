// The report card at the end of a round. Every round has the same two goals, because you
// never know what kind of market you are in: do better than buy and hold, and have a
// smaller fall along the way.

import { INVESTED_TICKS, type Game } from './game.ts'
import { getDividends, getFeesPaid } from './portfolio.ts'

export const GOAL = 'Beat buy and hold, with a smaller biggest fall'

export type Verdict = 'met' | 'half met' | 'missed' | 'not graded'

export interface Report {
  verdict: Verdict
  yourReturn: number
  holdReturn: number
  biggestFall: number // the user's worst drop from a high point, in percent
  holdFall: number // the same for buy and hold
  investedTicks: number
  trades: number
  feesPaid: number
  dividends: number // rupees received
}

export function getReport({ record, portfolio }: Game): Report {
  const yourReturn = record.you.at(-1)!
  const holdReturn = record.hold.at(-1)!
  const biggestFall = getBiggestFall(record.you)
  const holdFall = getBiggestFall(record.hold)

  const goalsMet = Number(yourReturn > holdReturn) + Number(biggestFall < holdFall)
  let verdict = (['missed', 'half met', 'met'] as const)[goalsMet] as Verdict
  if (record.investedTicks < INVESTED_TICKS) verdict = 'not graded'

  return {
    verdict, yourReturn, holdReturn, biggestFall, holdFall,
    investedTicks: record.investedTicks,
    trades: portfolio.trades.length,
    feesPaid: getFeesPaid(portfolio),
    dividends: getDividends(portfolio),
  }
}

// The worst drop from a high point to a later low point, in percent.
export function getBiggestFall(returns: number[]): number {
  let highest = -Infinity
  let worst = 0
  for (const percent of returns) {
    const value = 100 + percent
    highest = Math.max(highest, value)
    worst = Math.max(worst, ((highest - value) / highest) * 100)
  }
  return worst
}
