// Everything the share market needs to know about a company, whatever its business is.
// To add a new kind of company, give it accounts and a story of its own, and then add it
// to each function here.

import { bankProfiles, otherBankProfiles } from '../data/banks.ts'
import { groupProfiles, oilProfiles, otherGroupProfiles, otherOilProfiles } from '../data/energyCompanies.ts'
import { itProfiles, otherItProfiles } from '../data/itCompanies.ts'
import { otherPharmaProfiles, pharmaProfiles } from '../data/pharmaCompanies.ts'
import { addBankQuarter, createBanks, type Bank } from './bank.ts'
import { ordinaryBankProfit, publishedBankWorth, realBankWorth } from './bankValue.ts'
import type { Economy } from './economy.ts'
import {
  newsAtGroup, newsAtOilCompany, OIL_SWING, ordinaryGroupProfit, ordinaryOilProfit, publishedGroupWorth, publishedOilWorth,
  realGroupWorth, realOilWorth,
} from './energyValue.ts'
import { addGroupQuarter, createGroups, type GroupCompany } from './groupCompany.ts'
import { addItQuarter, createItCompanies, type ItCompany } from './itCompany.ts'
import { ordinaryItProfit, publishedItWorth, realItWorth } from './itValue.ts'
import { addOilQuarter, createOilCompanies, type OilCompany } from './oilCompany.ts'
import { addPharmaQuarter, createPharmaCompanies, type PharmaCompany } from './pharmaCompany.ts'
import { newsAtPharma, ordinaryPharmaProfit, publishedPharmaWorth, realPharmaWorth } from './pharmaValue.ts'

export type Company = Bank | ItCompany | GroupCompany | OilCompany | PharmaCompany
export type Kind = Company['kind']

// Every company the player can buy, in the order the share market keeps them.
export const companyProfiles = [...bankProfiles, ...itProfiles, ...groupProfiles, ...oilProfiles, ...pharmaProfiles]

export const createCompanies = (economy: Economy, seed: number): Company[] => [
  ...createBanks(economy, seed), ...createItCompanies(economy, seed), ...createGroups(economy, seed),
  ...createOilCompanies(economy, seed), ...createPharmaCompanies(economy, seed),
]

// The ones nobody can buy. They are only used for the averages on the company pages.
export const createOthers = (economy: Economy, seed: number): Company[] => [
  ...createBanks(economy, seed, otherBankProfiles), ...createItCompanies(economy, seed, otherItProfiles),
  ...createGroups(economy, seed, otherGroupProfiles), ...createOilCompanies(economy, seed, otherOilProfiles),
  ...createPharmaCompanies(economy, seed, otherPharmaProfiles),
]

export function addCompanyQuarter(company: Company, economy: Economy): Company {
  switch (company.kind) {
    case 'bank': return addBankQuarter(company, economy)
    case 'it': return addItQuarter(company, economy)
    case 'group': return addGroupQuarter(company, economy)
    case 'oil': return addOilQuarter(company, economy)
    case 'pharma': return addPharmaQuarter(company, economy)
  }
}

// The profit of a quarter without one-time luck, good or bad. For the energy companies,
// "pricesOf" can be another quarter. It shows what the profit would have been at the oil
// prices or refinery margins of that time.
export function ordinaryProfit(company: Company, index: number, pricesOf = index): number {
  switch (company.kind) {
    case 'bank': return ordinaryBankProfit(company, index)
    case 'it': return ordinaryItProfit(company, index)
    case 'group': return ordinaryGroupProfit(company, index, company.work[pricesOf].margin)
    case 'oil': return ordinaryOilProfit(company, index, company.work[pricesOf])
    case 'pharma': return ordinaryPharmaProfit(company, index)
  }
}

// Rupees per share, knowing everything. Keep this from the player.
export function realWorth(company: Company, interestRate: number): number {
  switch (company.kind) {
    case 'bank': return realBankWorth(company, interestRate)
    case 'it': return realItWorth(company, interestRate)
    case 'group': return realGroupWorth(company, interestRate)
    case 'oil': return realOilWorth(company, interestRate)
    case 'pharma': return realPharmaWorth(company, interestRate)
  }
}

// Rupees per share, judging only by the published accounts.
export function publishedWorth(company: Company, interestRate: number): number {
  switch (company.kind) {
    case 'bank': return publishedBankWorth(company, interestRate)
    case 'it': return publishedItWorth(company, interestRate)
    case 'group': return publishedGroupWorth(company, interestRate)
    case 'oil': return publishedOilWorth(company, interestRate)
    case 'pharma': return publishedPharmaWorth(company, interestRate)
  }
}

// How much the share moves when the oil price moves 1%. Everyone can see the oil price, so
// these shares react to it every day, without waiting for results.
export const oilSwing = (company: Company) =>
  company.kind === 'oil' || company.kind === 'group' ? OIL_SWING[company.kind] : 0

const KEPT = 0.78 // the part of its profit a bank keeps, after dividends

// How much the share should gain in a quarter if everything goes as expected. A bank grows
// with the profit it keeps. An IT company pays most of its profit out, and grows by
// winning more work. An oil producer hardly grows at all.
export function expectedGain(company: Company, forecast: number): number {
  if (company.kind === 'bank') return (forecast * KEPT) / company.quarters.at(-1)!.sheet.equity
  return { it: 0.019, group: 0.021, oil: 0.013, pharma: 0.02 }[company.kind]
}

// How strongly the share follows the whole market. 1 means it moves just as much.
export function marketSwing(company: Company): number {
  if (company.kind !== 'bank') return { it: 0.72, group: 1.08, oil: 1, pharma: 0.62 }[company.kind]
  // Banks with many personal loans swing more.
  const { unsecured, grossLoans } = company.quarters.at(-1)!
  return Math.min(1.4, Math.max(0.85, 0.85 + (unsecured / grossLoans) * 1.6))
}

// News about one company that breaks in the middle of a quarter.
export interface CompanyNews {
  type:
    | 'big deal' | 'client cut' | 'oil find' | 'field trouble' | 'phone prices up' | 'refinery repairs'
    | 'new medicine' | 'factory problems' | 'medicine copied'
  without: Company // the same company if it hadn't happened. It shows what the news is worth.
}

// "coming" is how the company will look when the quarter is over.
export function newsInQuarter(coming: Company): CompanyNews | null {
  if (coming.kind === 'bank') return null // a bank's news comes with its results
  if (coming.kind === 'oil') return newsAtOilCompany(coming)
  if (coming.kind === 'group') return newsAtGroup(coming)
  if (coming.kind === 'pharma') return newsAtPharma(coming)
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
