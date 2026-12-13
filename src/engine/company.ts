// Everything the share market needs to know about a company, whatever its business is.
// To add a new kind of company, give it accounts and a story of its own, and then add it
// to each function here.

import { bankProfiles, otherBankProfiles } from '../data/banks.ts'
import { itProfiles, otherItProfiles } from '../data/itCompanies.ts'
import { addBankQuarter, createBanks, type Bank } from './bank.ts'
import { ordinaryBankProfit, publishedBankWorth, realBankWorth } from './bankValue.ts'
import type { Economy } from './economy.ts'
import { addItQuarter, createItCompanies, type ItCompany } from './itCompany.ts'
import { ordinaryItProfit, publishedItWorth, realItWorth } from './itValue.ts'

export type Company = Bank | ItCompany
export type Kind = Company['kind']

// The companies with accounts, in the order the share market keeps them.
export const companyProfiles = [...bankProfiles, ...itProfiles]
export const hasAccounts = (symbol: string) => companyProfiles.some((profile) => profile.symbol === symbol)

export const createCompanies = (economy: Economy, seed: number): Company[] =>
  [...createBanks(economy, seed), ...createItCompanies(economy, seed)]

// The ones nobody can buy. They are only used for the averages on the company pages.
export const createOthers = (economy: Economy, seed: number): Company[] =>
  [...createBanks(economy, seed, otherBankProfiles), ...createItCompanies(economy, seed, otherItProfiles)]

export const addCompanyQuarter = (company: Company, economy: Economy): Company =>
  company.kind === 'bank' ? addBankQuarter(company, economy) : addItQuarter(company, economy)

// The profit of a quarter without one-time luck, good or bad.
export const ordinaryProfit = (company: Company, index: number) =>
  company.kind === 'bank' ? ordinaryBankProfit(company, index) : ordinaryItProfit(company, index)

// Rupees per share, knowing everything. Keep this from the player.
export const realWorth = (company: Company, interestRate: number) =>
  company.kind === 'bank' ? realBankWorth(company, interestRate) : realItWorth(company, interestRate)

// Rupees per share, judging only by the published accounts.
export const publishedWorth = (company: Company, interestRate: number) =>
  company.kind === 'bank' ? publishedBankWorth(company, interestRate) : publishedItWorth(company, interestRate)

const KEPT = 0.78 // the part of its profit a bank keeps, after dividends

// How much the share should gain in a quarter if everything goes as expected. A bank grows
// with the profit it keeps. An IT company pays most of its profit out, and grows by
// winning more work.
export const expectedGain = (company: Company, forecast: number) =>
  company.kind === 'bank' ? (forecast * KEPT) / company.quarters.at(-1)!.sheet.equity : 0.019

// How strongly the share follows the whole market. 1 means it moves just as much.
export function marketSwing(company: Company): number {
  if (company.kind === 'it') return 0.72
  // Banks with many personal loans swing more.
  const { unsecured, grossLoans } = company.quarters.at(-1)!
  return Math.min(1.4, Math.max(0.85, 0.85 + (unsecured / grossLoans) * 1.6))
}

// News about one company that breaks in the middle of a quarter.
export interface CompanyNews {
  type: 'big deal' | 'client cut'
  without: Company // the same company if it hadn't happened. It shows what the news is worth.
}

// "coming" is how the company will look when the quarter is over.
export function newsInQuarter(coming: Company): CompanyNews | null {
  if (coming.kind === 'bank') return null // a bank's news comes with its results
  const last = coming.quarters.at(-1)!
  const bigDeal = coming.bigDeals.at(-1)!
  const replaceLast = (changes: Partial<typeof last>): Company =>
    ({ ...coming, quarters: [...coming.quarters.slice(0, -1), { ...last, ...changes }] })
  if (last.cancelled > 0) {
    // Losing the work hurts, but it also leaves the company depending less on one client.
    const { biggestClient, revenue } = coming.quarters.at(-2)!
    const health = { ...coming.health, clientShare: (biggestClient / revenue) * 100 }
    const without = replaceLast({ cancelled: 0, orderBook: last.orderBook + last.cancelled })
    return { type: 'client cut', without: { ...without, health } as Company }
  }
  if (bigDeal > 0) {
    // An ordinary quarter has a little of this in it already.
    const extra = Math.round(bigDeal * 0.87)
    return { type: 'big deal', without: replaceLast({ newDeals: last.newDeals - extra, orderBook: last.orderBook - extra }) }
  }
  return null
}
