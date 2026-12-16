// Makes any company's files. The website and the PDF maker both use this, so a file
// always says the same thing in both places.

import { looks } from '../data/looks.ts'
import type { Company } from '../engine/company.ts'
import type { Economy } from '../engine/economy.ts'
import { makeBankReport } from './bankLetters.ts'
import { annualReport, quarterlyResult } from './bankPages.ts'
import { makeGroupReport } from './groupLetters.ts'
import { industryAnnualReport, industryQuarterlyResult } from './industryPages.ts'
import { makeItReport } from './itLetters.ts'
import { itAnnualReport, itQuarterlyResult } from './itPages.ts'
import { makeOilReport } from './oilLetters.ts'
import { annualName, quarterName, type Look } from './pages.ts'
import { makePharmaReport } from './pharmaLetters.ts'

export interface CompanyFile {
  title: string
  look: Look
  pages: string[]
}

// The year is counted from 0. It needs two earlier years to compare with.
export function annualFile(company: Company, economy: Economy, year: number): CompanyFile {
  const look = looks[company.symbol]
  return { title: `${company.name}, annual report ${annualName(year)}`, look, pages: annualPages(company, economy, look, year) }
}

function annualPages(company: Company, economy: Economy, look: Look, year: number): string[] {
  switch (company.kind) {
    case 'bank': return annualReport(makeBankReport(company, economy, look, year), year)
    case 'it': return itAnnualReport(makeItReport(company, economy, look, year), year)
    case 'group': return industryAnnualReport(makeGroupReport(company, look, year), year)
    case 'oil': return industryAnnualReport(makeOilReport(company, look, year), year)
    case 'pharma': return industryAnnualReport(makePharmaReport(company, look, year), year)
  }
}

export function resultsFile(company: Company, economy: Economy, quarter: number): CompanyFile {
  const look = looks[company.symbol]
  const title = `${company.name}, results for ${quarterName(quarter).replace('-', ' ')}`
  return { title, look, pages: resultsPages(company, economy, look, quarter) }
}

function resultsPages(company: Company, economy: Economy, look: Look, quarter: number): string[] {
  const newestYear = Math.floor(company.quarters.length / 4) - 1
  switch (company.kind) {
    case 'bank': return quarterlyResult(makeBankReport(company, economy, look, newestYear), quarter)
    case 'it': return itQuarterlyResult(makeItReport(company, economy, look, newestYear), quarter)
    case 'group': return industryQuarterlyResult(makeGroupReport(company, look, newestYear), quarter)
    case 'oil': return industryQuarterlyResult(makeOilReport(company, look, newestYear), quarter)
    case 'pharma': return industryQuarterlyResult(makePharmaReport(company, look, newestYear), quarter)
  }
}
