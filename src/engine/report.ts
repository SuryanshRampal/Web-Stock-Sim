// The report card at the end of a round: the goal, and whether it was met.

import { getMarkets, INVESTED_TICKS, type Game } from './game.ts'
import { getFeesPaid } from './portfolio.ts'
import type { ScenarioName } from './scenarios.ts'

export const MAX_FALL = 10 // percent, for the Crash goal

const goals: Record<ScenarioName, string> = {
  'Bull Market': 'Beat buy and hold',
  'Bear Market': 'Lose less than buy and hold',
  Crash: `Never fall more than ${MAX_FALL}% from your highest point`,
  Sideways: 'End with a profit after fees',
  Realistic: 'Beat buy and hold',
}

export type Verdict = 'met' | 'missed' | 'not graded'

export interface Report {
  goal: string
  verdict: Verdict
  yourReturn: number
  holdReturn: number
  biggestFall: number // the user's worst drop from a high point, in percent
  investedTicks: number
  trades: number
  feesPaid: number
}

// The goal for this round, or null while a Challenge round is still a secret.
export function getGoal(game: Game): string | null {
  const kind = getGoalKind(game)
  return kind && goals[kind]
}

export function getReport(game: Game): Report | null {
  const kind = getGoalKind(game)
  if (!kind) return null

  const { record, portfolio } = game
  const yourReturn = record.you.at(-1)!
  const holdReturn = record.hold.at(-1)!
  const biggestFall = getBiggestFall(record.you)

  let met = yourReturn > holdReturn
  if (kind === 'Crash') met = biggestFall <= MAX_FALL
  if (kind === 'Sideways') met = yourReturn > 0

  let verdict: Verdict = met ? 'met' : 'missed'
  if (record.investedTicks < INVESTED_TICKS) verdict = 'not graded'

  return {
    goal: goals[kind],
    verdict,
    yourReturn,
    holdReturn,
    biggestFall,
    investedTicks: record.investedTicks,
    trades: portfolio.trades.length,
    feesPaid: getFeesPaid(portfolio),
  }
}

// Which goal applies. A Practice round that switched market has no single
// market to judge, so it uses the Realistic goal.
function getGoalKind(game: Game): ScenarioName | null {
  const markets = getMarkets(game)
  if (!markets) return null
  if (game.mode === 'challenge') return game.market.scenario.name
  return markets.length > 1 ? 'Realistic' : markets[0]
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
