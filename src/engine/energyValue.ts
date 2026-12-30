// What an energy company's share is worth, worked out in two ways, like bankValue.ts does
// for banks: knowing everything, and judging only by the published accounts.
//
// Oil prices go up and down for everyone, so a year of dear oil says little about the
// company itself. Profits are first worked out again as if oil cost its usual price.

import type { GroupCompany } from './groupCompany.ts'
import { limit } from './numbers.ts'
import { pricesFor, sell, type OilCompany, type OilPrices, type OilWork } from './oilCompany.ts'

const AFTER_TAX = 0.75 // about how much of a gain or loss is left after tax
const USUAL_OIL = 78 // dollars a barrel, over many years

// How much a share moves when oil moves 1%. Measured from ONGC and Reliance, 2014 to 2026.
export const OIL_SWING = { oil: 0.38, group: 0.1 }
const oilEffect = (kind: 'oil' | 'group', outlook: number) => (outlook / USUAL_OIL) ** OIL_SWING[kind]

// The last four quarters, or fewer if there aren't four yet, at a yearly rate.
function overYear(count: number, amountOf: (index: number) => number, skip = 0): number {
  const last = count - 1 - skip
  const indexes = Array.from({ length: Math.min(4, last + 1) }, (_, i) => last - i)
  return (indexes.reduce((total, i) => total + amountOf(i), 0) / indexes.length) * 4
}

// ---------- The oil producer ----------

export const keeps = ({ oil, gas }: OilWork, prices: OilPrices) => {
  const { oilSold, gasSold, royalties, extraTax } = sell(oil, gas, prices)
  return oilSold + gasSold - royalties - extraTax
}

// The profit of a quarter without one-time luck. Pass other prices to see what it would
// have been at those.
export function ordinaryOilProfit(company: OilCompany, index: number, prices: OilPrices = company.work[index]): number {
  const { oneOff, profit } = company.quarters[index]
  const work = company.work[index]
  return profit - (oneOff - company.writeOffs[index] + keeps(work, work) - keeps(work, prices)) * AFTER_TAX
}

// Big news at the company this quarter, and how it would look if that hadn't happened.
export function newsAtOilCompany(company: OilCompany) {
  const last = company.work.at(-1)!
  const bigFind = company.bigFinds.at(-1)!
  const cut = company.outputCuts.at(-1)!
  if (bigFind > 0) {
    const work = [...company.work.slice(0, -1), { ...last, found: last.found - bigFind, reserves: last.reserves - bigFind }]
    return { type: 'oil find' as const, without: { ...company, work } }
  }
  if (cut > 0) {
    const was = { ...last, oil: last.oil / (1 - cut / 100) }
    const quarter = company.quarters.at(-1)!
    const profit = quarter.profit + (keeps(was, was) - keeps(last, last)) * AFTER_TAX
    return {
      type: 'field trouble' as const,
      without: { ...company, work: [...company.work.slice(0, -1), was], quarters: [...company.quarters.slice(0, -1), { ...quarter, profit }] },
    }
  }
  return null
}

// A year's profit at the usual oil price, if it goes on pumping as much as it does now.
function usualOilProfit(company: OilCompany): number {
  const { work } = company
  const prices = pricesFor(USUAL_OIL, work.at(-1)!.rupee)
  const year = overYear(work.length, (i) => ordinaryOilProfit(company, i, prices))
  const pace = keeps(work.at(-1)!, prices) * 4
  return year + (pace - overYear(work.length, (i) => keeps(work[i], prices))) * AFTER_TAX * 0.8
}

// Rupees for every ₹1 of yearly profit. It is low, because the oil runs out one day.
const oilMultiple = (growth: number, yearsLeft: number, interestRate: number) =>
  7.5 * Math.exp((growth - 0.5) * 0.036 + limit(yearsLeft / 9.4 - 1, -0.4, 0.4) * 0.45 - (interestRate - 5.75) * 0.035)

const yearsLeft = ({ work }: OilCompany) => work.at(-1)!.reserves / overYear(work.length, (i) => work[i].pumped)

// Rupees per share, knowing everything. The player only sees this at the end.
export function realOilWorth(company: OilCompany, interestRate: number): number {
  const { health, unadmitted, work, shares } = company
  const newlyHidden = overYear(work.length, (i) => unadmitted[i + 1] - unadmitted[i])
  const honestProfit = usualOilProfit(company) - newlyHidden * AFTER_TAX
  const growth = health.growth + (health.replaced - 97) * 0.09
  const worth = honestProfit * oilMultiple(growth, yearsLeft(company), interestRate) * oilEffect('oil', work.at(-1)!.oilOutlook)
  return (worth - unadmitted.at(-1)! * AFTER_TAX) / shares
}

// Rupees per share, judging only by the published accounts. Like many real investors, it
// looks mostly at profit and output, and pays less attention to what was found.
export function publishedOilWorth(company: OilCompany, interestRate: number): number {
  const { work, shares } = company
  const pumped = (skip: number) => overYear(work.length, (i) => work[i].pumped, skip)
  const trust = limit((work.length - 4) / 4, 0, 1)
  const growth = trust === 0 ? 0 : (pumped(0) / pumped(Math.min(4, work.length - 4)) - 1) * 100
  const replaced = limit((overYear(work.length, (i) => work[i].found) / pumped(0)) * 100, 40, 160)
  const expected = 0.5 + (limit(growth, -9, 9) * 0.8 + (replaced - 95) * 0.015) * trust
  return (usualOilProfit(company) * oilMultiple(expected, yearsLeft(company), interestRate) * oilEffect('oil', work.at(-1)!.oilOutlook)) / shares
}

// ---------- The group ----------

// The profit of a quarter without one-time luck. Pass another margin to see what it would
// have been if refineries had earned that on every barrel.
export function ordinaryGroupProfit(company: GroupCompany, index: number, margin = company.work[index].margin): number {
  const { oneOff, profit } = company.quarters[index]
  const work = company.work[index]
  const fuel = (work.barrels * (margin - work.margin) * work.rupee) / 10000
  return profit - (oneOff - company.writeOffs[index] - fuel) * AFTER_TAX
}

// Big news at the company this quarter, and how it would look if that hadn't happened.
export function newsAtGroup(company: GroupCompany) {
  const last = company.work.at(-1)!
  const quarter = company.quarters.at(-1)!
  const rise = company.priceRises.at(-1)!
  const repair = company.repairs.at(-1)!
  const without = (changes: Partial<typeof last>, moreProfit: number): GroupCompany => ({
    ...company,
    work: [...company.work.slice(0, -1), { ...last, ...changes }],
    quarters: [...company.quarters.slice(0, -1), { ...quarter, profit: quarter.profit + moreProfit * AFTER_TAX }],
  })
  if (rise > 0) {
    const gained = last.phoneProfit * (1 - 1 / (1 + rise / 100))
    return { type: 'phone prices up' as const, without: without({ phoneProfit: last.phoneProfit - gained }, -gained) }
  }
  if (repair > 0) {
    const barrels = last.barrels / (1 - repair / 100)
    const lost = ((barrels - last.barrels) * last.margin * last.rupee) / 10000
    return { type: 'refinery repairs' as const, without: without({ barrels, fuelProfit: last.fuelProfit + lost }, lost) }
  }
  return null
}

const moneyMood = (interestRate: number) => Math.exp((interestRate - 5.75) * -0.045)

// Rupees per share, knowing everything: what each of the three businesses is worth alone,
// less what the group owes. The player only sees this at the end.
export function realGroupWorth(company: GroupCompany, interestRate: number): number {
  const { health, unadmitted, quarters, work, shares } = company
  const { sheet } = quarters.at(-1)!
  const { usualMargin, oilOutlook } = work.at(-1)!
  const fuel = overYear(work.length, (i) => work[i].fuelProfit + (work[i].barrels * (usualMargin - work[i].margin) * work[i].rupee) / 10000)
  const phones = work.at(-1)!.phoneProfit * 4 // phones have no good or bad seasons, so the newest quarter is the best guide
  const shops = overYear(work.length, (i) => work[i].shopProfit)
  const phoneGrowth = health.customers + health.bills
  const shopGrowth = health.newShops * 0.25 + health.shopSales

  const businesses = fuel * 6.3 + phones * 13.6 * Math.exp((phoneGrowth - 9.7) * 0.055) + shops * 25 * Math.exp((shopGrowth - 8) * 0.075)
  // Half of what is spent on building usually turns into worth, and less when it is wasted.
  const projects = (sheet.projects - unadmitted.at(-1)!) * limit(0.5 - health.hiding * 0.35, 0.1, 0.5)
  const owed = sheet.debt - sheet.cash - sheet.investments + unadmitted.at(-1)! * 0.4
  return ((businesses * oilEffect('group', oilOutlook) + projects) * moneyMood(interestRate) - owed) / shares
}

// Rupees per share, judging only by the published accounts. Like many real investors, it
// looks mostly at how fast the total profit grows, and less at which business earned it.
export function publishedGroupWorth(company: GroupCompany, interestRate: number): number {
  const { quarters, work, shares } = company
  // Investors know that fuel margins come and go, but they don't fully trust that.
  const usual = work.reduce((total, quarter) => total + quarter.margin, 0) / work.length
  const profitAt = (skip: number) => overYear(work.length, (i) => ordinaryGroupProfit(company, i, usual * 0.7 + work[i].margin * 0.3), skip)
  const earned = (skip: number) => overYear(work.length, (i) => work[i].phoneProfit + work[i].shopProfit, skip)

  const trust = limit((work.length - 4) / 4, 0, 1)
  const past = Math.min(4, work.length - 4)
  const profitGrowth = trust === 0 ? 4 : (profitAt(0) / profitAt(past) - 1) * 100
  const newGrowth = trust === 0 ? 10 : (earned(0) / earned(past) - 1) * 100
  const phonesNow = (work.at(-1)!.phoneProfit * 4 - overYear(work.length, (i) => work[i].phoneProfit)) * AFTER_TAX
  const { debt, equity } = quarters.at(-1)!.sheet
  const pull = (limit(profitGrowth - 4, -20, 20) * 0.45 + limit(newGrowth - 11, -12, 12) * 0.7) * trust - limit((debt / equity - 0.54) * 30, -6, 6)
  return ((profitAt(0) + phonesNow) * 23.8 * Math.exp(pull * 0.02) * moneyMood(interestRate) * oilEffect('group', work.at(-1)!.oilOutlook)) / shares
}
