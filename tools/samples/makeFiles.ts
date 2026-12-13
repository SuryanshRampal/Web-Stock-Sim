// Makes the files for the two hand-made sample banks. Run it with: npm run samples

import { join } from 'node:path'
import { bankLooks } from '../../src/data/bankLooks.ts'
import { annualReport, quarterlyResult, type Report } from '../../src/files/bankPages.ts'
import { findProblems } from '../checkBank.ts'
import { makePdfs } from '../makePdf.ts'
import { hdbc, icidi } from './sampleBanks.ts'
import { hdbcSample, icidiSample, writeWords } from './words.ts'

const samples = [
  { short: 'HDBC', symbol: 'HDBCBANK', accounts: hdbc, sample: hdbcSample },
  { short: 'ICIDI', symbol: 'ICIDIBANK', accounts: icidi, sample: icidiSample },
]

makePdfs(join(import.meta.dirname, 'files'), samples.flatMap(({ short, symbol, accounts, sample }) => {
  const problems = findProblems(accounts)
  if (problems.length > 0) throw new Error(`The accounts don't add up:\n${problems.join('\n')}`)
  const look = bankLooks[symbol]
  const report: Report = { accounts, look, loanMix: sample.loanMix, words: (years) => writeWords(sample, years) }
  return [
    { name: `${short}-quarterly-results-Q1-FY27`, title: `${accounts.name}: results for Q1 FY27 (simulated)`, look, pages: quarterlyResult(report, 12) },
    { name: `${short}-annual-report-FY26`, title: `${accounts.name}: annual report 2025–26 (simulated)`, look, pages: annualReport(report, 2) },
  ]
}))
