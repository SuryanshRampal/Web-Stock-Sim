// Makes any company's files. The website and the PDF maker both use this, so a file
// always says the same thing in both places.

import { looks } from '../data/looks.ts'
import type { Company } from '../engine/company.ts'
import type { Economy } from '../engine/economy.ts'
import { makeBankReport } from './bankLetters.ts'
import { annualReport, quarterlyResult } from './bankPages.ts'
import { makeItReport } from './itLetters.ts'
import { itAnnualReport, itQuarterlyResult } from './itPages.ts'
import { annualName, quarterName, type Look } from './pages.ts'

export interface CompanyFile {
  title: string
  look: Look
  pages: string[]
}

// The year is counted from 0. It needs two earlier years to compare with.
export function annualFile(company: Company, economy: Economy, year: number): CompanyFile {
  const look = looks[company.symbol]
  return {
    title: `${company.name}, annual report ${annualName(year)}`,
    look,
    pages: company.kind === 'bank'
      ? annualReport(makeBankReport(company, economy, look, year), year)
      : itAnnualReport(makeItReport(company, economy, look, year), year),
  }
}

export function resultsFile(company: Company, economy: Economy, quarter: number): CompanyFile {
  const look = looks[company.symbol]
  const newestYear = Math.floor(company.quarters.length / 4) - 1
  return {
    title: `${company.name}, results for ${quarterName(quarter).replace('-', ' ')}`,
    look,
    pages: company.kind === 'bank'
      ? quarterlyResult(makeBankReport(company, economy, look, newestYear), quarter)
      : itQuarterlyResult(makeItReport(company, economy, look, newestYear), quarter),
  }
}
