// What a medicine company's share is worth, worked out in two ways, like bankValue.ts does
// for banks: knowing everything, and judging only by the published accounts.

import { limit } from './numbers.ts'
import { KEEPS, type PharmaCompany } from './pharmaCompany.ts'

const AFTER_TAX = 0.75 // about how much of a gain or loss is left after tax
const USUAL_GROWTH = 7.5 // percent a year

// The last four quarters, or fewer if there aren't four yet, at a yearly rate.
function overYear(count: number, amountOf: (index: number) => number, skip = 0): number {
  const last = count - 1 - skip
  const indexes = Array.from({ length: Math.min(4, last + 1) }, (_, i) => last - i)
  return (indexes.reduce((total, i) => total + amountOf(i), 0) / indexes.length) * 4
}

// The profit of a quarter without one-time luck, good or bad.
export function ordinaryPharmaProfit(company: PharmaCompany, index: number): number {
  const { oneOff, profit } = company.quarters[index]
  return profit - (oneOff - company.writeOffs[index] - company.failures[index]) * AFTER_TAX
}

// Big news at the company this quarter, and how it would look if that hadn't happened.
export function newsAtPharma(company: PharmaCompany) {
  const last = company.work.at(-1)!
  const quarter = company.quarters.at(-1)!
  const without = (changes: Partial<typeof last>, moreProfit = 0): PharmaCompany => ({
    ...company,
    work: [...company.work.slice(0, -1), { ...last, ...changes }],
    quarters: [...company.quarters.slice(0, -1), { ...quarter, profit: quarter.profit + moreProfit * AFTER_TAX }],
  })
  const approval = company.approvals.at(-1)!
  const cut = company.factoryCuts.at(-1)!
  const copied = company.copied.at(-1)!
  if (copied > 0) return { type: 'medicine copied' as const, without: { ...without({ luck: copied }, copied - last.luck), copied: [...company.copied.slice(0, -1), 0] } }
  if (approval > 0) return { type: 'new medicine' as const, without: without({ earning: last.earning - approval / 4 }, -approval / 4) }
  if (cut > 0) {
    const copies = company.pace.copies * (last.rupee / 10) * KEEPS.copies
    const lost = copies * (1 / (1 - cut / 100) - 1)
    return { type: 'factory problems' as const, without: without({ earning: last.earning + lost, problems: Math.max(0, last.problems - 3) }, lost) }
  }
  return null
}

// A year's profit at the pace it has now, leaving out the extra luck from its biggest medicine.
function steadyProfit(company: PharmaCompany, skip = 0): number {
  const { work } = company
  const year = overYear(work.length, (i) => ordinaryPharmaProfit(company, i) - work[i].luck * AFTER_TAX, skip)
  const pace = work[work.length - 1 - skip].earning * 4
  return year + (pace - overYear(work.length, (i) => work[i].earning, skip)) * AFTER_TAX * 0.9
}

const moneyMood = (interestRate: number) => Math.exp((interestRate - 5.75) * -0.03)

// Rupees per share, knowing everything. The player only sees this at the end.
export function realPharmaWorth(company: PharmaCompany, interestRate: number): number {
  const { health, profile, quarters, stories, storyQuartersLeft, unadmitted, work, shares } = company
  const { income, revenue } = quarters.at(-1)!
  const part = (name: string) => income[name] / revenue
  const growth = part('India') * health.india + part('Other countries') * health.elsewhere
    + part('The US, copies of older medicines') * health.copies + part('The US, new medicines of our own') * health.ownNew * 1.25

  // Research it skipped has to be paid for one day, and so does medicine nobody wanted.
  const skipped = overYear(quarters.length, (i) => quarters[i].revenue) * (profile.research / 100) * (1 - health.research / 100)
  const newlyHidden = overYear(work.length, (i) => unadmitted[i + 1] - unadmitted[i])
  const honestProfit = steadyProfit(company) - (skipped * 0.35 + newlyHidden) * AFTER_TAX
  const worth = honestProfit * profile.usualPrice * Math.exp((growth - USUAL_GROWTH) * 0.045 - (work.at(-1)!.problems - 7) * 0.006)

  // The luck lasts only until others may sell the same medicine.
  const isLucky = stories.at(-1)!.story === 'one lucky medicine'
  const years = isLucky ? Math.min(4, storyQuartersLeft / 4) + 0.3 : 0.4
  return (worth * moneyMood(interestRate) + (work.at(-1)!.luck * 4 * years - unadmitted.at(-1)!) * AFTER_TAX) / shares
}

// Rupees per share, judging only by the published accounts. Like many real investors, it
// looks mostly at sales and profit, and pays less attention to why they are growing.
export function publishedPharmaWorth(company: PharmaCompany, interestRate: number): number {
  const { profile, quarters, work, shares } = company
  const trust = limit((quarters.length - 4) / 4, 0, 1)
  const past = Math.min(4, quarters.length - 4)
  const sales = (skip: number) => overYear(quarters.length, (i) => quarters[i].revenue, skip)
  const growth = trust === 0 ? 9 : (sales(0) / sales(past) - 1) * 100
  const profitGrowth = trust === 0 ? 9 : (steadyProfit(company) / steadyProfit(company, past) - 1) * 100
  const expected = (limit(growth - 9, -10, 10) * 0.5 + limit(profitGrowth - 9, -18, 18) * 0.1) * trust
  const { problems, luck, waiting } = work.at(-1)!
  const pipeline = trust === 0 ? 0 : limit(waiting / work[work.length - 1 - past].waiting - 1, -0.3, 0.3)
  const mood = Math.exp(expected * 0.034 + pipeline * 0.12 - limit(problems - 7, -5, 12) * 0.004)

  // Everyone knows that a medicine like this won't last, but not when it will end.
  const isOver = company.copied.slice(-3).some((amount) => amount > 0)
  const worth = steadyProfit(company) * profile.usualPrice * mood * moneyMood(interestRate) + luck * 4 * AFTER_TAX * (isOver ? 1 : 10)
  return worth / shares
}
