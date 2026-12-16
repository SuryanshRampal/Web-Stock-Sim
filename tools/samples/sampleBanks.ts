// The two hand-made sample banks. Their assumptions are typed in, quarter by quarter,
// from Q1 FY24 to Q1 FY27. They are made up, and not taken from any real company.

import { openAccounts, runQuarter, type Accounts, type Assumptions } from '../../src/engine/bankAccounts.ts'
import { dividendDue } from '../../src/engine/dividends.ts'

interface SampleInput {
  name: string
  shares: number
  dividends: number[]
  opening: { loans: number; badLoans: number; setAside: number; equity: number; borrowings: number; fixed: number }
  quarters: Assumptions[]
}

function run({ name, shares, dividends, opening, quarters }: SampleInput): Accounts {
  const { loansToDeposits, lowCostShare } = quarters[0]
  const accounts: Accounts = {
    name, shares, dividends, quarters: [],
    opening: openAccounts({ ...opening, shareCapital: shares, loansToDeposits, lowCostShare }),
  }
  quarters.forEach((assumptions, i) => {
    accounts.quarters.push(runQuarter(assumptions, accounts.quarters.at(-1) ?? accounts.opening, dividendDue({ ...accounts, kind: 'bank' }, i)))
  })
  return accounts
}


// Turns the tables below (one row per assumption) into one set of assumptions per quarter.
function quartersFrom(table: Record<Exclude<keyof Assumptions, 'oneOffGain' | 'bondYield' | 'borrowingCost'>, number[]>, gains: Record<number, number>) {
  return Array.from({ length: 13 }, (_, i) => {
    const entry = Object.fromEntries(Object.entries(table).map(([key, values]) => [key, values[i]]))
    return { ...entry, oneOffGain: gains[i] ?? 0 } as unknown as Assumptions
  })
}

const hdbcInput: SampleInput = {
  name: 'HDBC Bank',
  shares: 255,
  dividends: [9, 10.5, 12, 13.5],
  opening: { loans: 468200, badLoans: 7210, setAside: 5180, equity: 63900, borrowings: 61500, fixed: 5900 },
  quarters: quartersFrom({
    //                     FY24                    FY25                    FY26                    Q1 FY27
    loanGrowth:      [ 9.6, 12.1, 12.8, 15.4,  8.9, 11.2, 12.3, 14.1,  8.1, 10.6, 11.9, 13.2,  8.4],
    unsecuredShare:  [12.1, 12.1, 12.2, 12.2, 12.1, 12.0, 12.0, 11.9, 11.8, 11.8, 11.7, 11.7, 11.6],
    loanYield:       [9.12, 9.18, 9.21, 9.24, 9.25, 9.24, 9.22, 9.18, 9.08, 8.97, 8.91, 8.90, 8.93],
    depositCost:     [4.68, 4.76, 4.83, 4.89, 4.94, 4.97, 4.98, 4.96, 4.88, 4.78, 4.71, 4.68, 4.69],
    lowCostShare:    [42.6, 42.1, 41.8, 42.3, 41.4, 41.0, 40.8, 41.5, 40.7, 40.6, 40.5, 41.2, 40.6],
    loansToDeposits: [84.1, 84.3, 84.6, 84.2, 84.5, 84.4, 84.6, 84.1, 84.2, 84.3, 84.5, 84.0, 84.2],
    fees:            [0.93, 0.96, 0.99, 1.08, 0.92, 0.96, 0.98, 1.07, 0.91, 0.95, 0.98, 1.06, 0.92],
    costToIncome:    [42.1, 41.9, 41.6, 42.4, 41.8, 41.5, 41.2, 41.9, 41.6, 41.4, 41.0, 41.7, 41.3],
    newBadLoans:     [1.52, 1.44, 1.41, 1.33, 1.49, 1.42, 1.38, 1.30, 1.51, 1.43, 1.36, 1.29, 1.47],
    recovered:       [50.0, 52.0, 54.0, 58.0, 48.0, 50.0, 52.0, 56.0, 47.0, 50.0, 52.0, 55.0, 48.0],
    writtenOff:      [38.0, 39.0, 40.0, 46.0, 36.0, 38.0, 40.0, 45.0, 36.0, 37.0, 39.0, 44.0, 36.0],
    cover:           [72.1, 72.4, 72.9, 73.6, 73.8, 74.1, 74.3, 75.0, 75.1, 75.3, 75.6, 76.2, 76.3],
  }, {}),
}

const icidiInput: SampleInput = {
  name: 'ICIDI Bank',
  shares: 142,
  dividends: [7, 8.5, 11, 14],
  opening: { loans: 262400, badLoans: 4880, setAside: 3790, equity: 39800, borrowings: 41200, fixed: 3350 },
  quarters: quartersFrom({
    //                     FY24                    FY25                    FY26                    Q1 FY27
    loanGrowth:      [15.8, 17.9, 18.8, 21.5, 17.6, 20.8, 21.9, 24.6, 20.1, 22.7, 23.8, 26.9, 21.2],
    unsecuredShare:  [12.9, 13.2, 13.6, 14.1, 14.8, 15.6, 16.5, 17.4, 18.4, 19.5, 20.7, 22.0, 23.1],
    loanYield:       [9.62, 9.70, 9.76, 9.82, 9.90, 9.95, 9.99, 10.02, 9.99, 9.95, 9.96, 10.02, 10.08],
    depositCost:     [4.71, 4.80, 4.90, 4.99, 5.08, 5.16, 5.22, 5.27, 5.27, 5.25, 5.27, 5.31, 5.38],
    lowCostShare:    [43.8, 43.1, 42.4, 42.2, 41.0, 40.1, 39.3, 38.9, 37.6, 36.5, 35.5, 35.0, 33.8],
    loansToDeposits: [83.2, 83.7, 84.3, 84.5, 85.4, 86.1, 86.8, 87.1, 88.0, 88.9, 89.6, 90.1, 91.2],
    fees:            [1.08, 1.11, 1.15, 1.26, 1.12, 1.16, 1.21, 1.33, 1.18, 1.22, 1.27, 1.39, 1.24],
    costToIncome:    [43.2, 42.8, 42.4, 42.9, 42.3, 41.8, 41.3, 41.7, 41.0, 40.5, 40.0, 40.4, 39.8],
    newBadLoans:     [1.84, 1.80, 1.79, 1.76, 1.96, 2.00, 2.04, 2.06, 2.31, 2.46, 2.58, 2.69, 3.02],
    recovered:       [46.0, 47.0, 48.0, 50.0, 43.0, 43.0, 43.0, 45.0, 38.0, 37.0, 36.0, 38.0, 32.0],
    writtenOff:      [42.0, 43.0, 45.0, 52.0, 49.0, 52.0, 56.0, 66.0, 66.0, 72.0, 78.0, 92.0, 82.0],
    cover:           [77.7, 77.6, 77.4, 77.1, 76.2, 75.1, 73.8, 72.4, 70.2, 67.6, 64.8, 61.9, 59.6],
  }, { 11: 940 }),
}

export const hdbc = run(hdbcInput)
export const icidi = run(icidiInput)
