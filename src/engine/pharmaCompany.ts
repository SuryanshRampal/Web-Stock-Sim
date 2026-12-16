// A medicine company, with a hidden story. It works much like oilCompany.ts: the story
// decides where the company is slowly heading, prices in the US push on it along the way,
// and industryAccounts.ts turns the result into full accounts.
//
// Medicines take years to make, so today's profit comes from work done long ago. A company
// can look better for a while by spending less on research and on its factories, or because
// one medicine is selling very well. Neither lasts.

import { pharmaProfiles, type PharmaProfile } from '../data/pharmaCompanies.ts'
import { dividendDue } from './dividends.ts'
import type { Economy } from './economy.ts'
import { getIndustryYears, openIndustryAccounts, runIndustryQuarter, type IndustryAccounts } from './industryAccounts.ts'
import { limit, roundToHalf, roundToTen } from './numbers.ts'
import { makeOwners, moveOwners, type Owners } from './owners.ts'
import { nextRandom, pickWeighted, randomBetween, randomWhole, wobble, type RandomSource } from './random.ts'

export type PharmaStory = 'steady' | 'one lucky medicine' | 'cutting corners' | 'new medicines on the way' | 'cleaning up'

// The hidden state of the company. Each number drifts a little every quarter.
interface Health {
  india: number // how fast sales are growing in a year, in percent
  copies: number
  ownNew: number
  elsewhere: number
  research: number // spending on research, where 100 is normal for this company
  problems: number // new problems that inspectors find in its factories in a quarter
  hiding: number // 0 to about 1. How many medicines it pushes onto shops that can't sell them.
}

// What makes this company different from others with the same story.
interface Character {
  health: Health
  storyStrength: number
  biggest: number // its biggest copy normally sells this much, as a percent of its other copies
}

// What the company did in a quarter. Everything here is in its reports, except the last two.
export interface PharmaWork {
  dollars: number // sales in the US, in millions
  biggestShare: number // percent of its US sales from its biggest copied medicine
  rupee: number // rupees for one dollar
  waiting: number // medicines waiting for the US regulator to say yes
  approved: number // medicines that got a yes
  problems: number // problems found by inspectors that still have to be fixed
  research: number // crores
  luck: number // crores earned from its biggest copy, beyond what it usually brings in. Not in the reports.
  earning: number // crores a quarter that everything else brings in at its newest pace. Not in the reports.
}

export interface PharmaCompany extends IndustryAccounts, RandomSource {
  kind: 'pharma'
  symbol: string
  profile: PharmaProfile
  bossStyle: 'plain' | 'proud' // how the boss writes. It says nothing about how healthy the company is.
  character: Character
  health: Health
  pace: Pace // what it can sell in a quarter
  usPrices: number // what it is paid for a copy in the US, where 1 is normal
  stories: { story: PharmaStory; startedAt: number }[] // oldest first. Keep these from the player.
  storyQuartersLeft: number
  work: PharmaWork[] // one for each quarter
  unadmitted: number[] // crores of medicines that shops will send back. The first is the opening amount. Keep it from the player.
  writeOffs: number[] // unusually large amounts sent back, one for each quarter. Usually 0.
  failures: number[] // crores lost when a promising medicine didn't work. Usually 0.
  approvals: number[] // extra yearly profit, in crores, from an important new medicine. Usually 0.
  factoryCuts: number[] // percent of its US copies lost to trouble at a factory. Usually 0.
  copied: number[] // crores of profit a quarter that will go, because others now sell its biggest medicine. Usually 0.
  owners: Owners[] // one for each quarter
}

interface Pace {
  india: number
  copies: number
  biggest: number
  ownNew: number
  elsewhere: number
}

// Where each story leads, as changes from what is normal for the company.
const directions: Record<PharmaStory, Health> = {
  steady: { india: 0, copies: 0, ownNew: 0, elsewhere: 0, research: 0, problems: 0, hiding: 0 },
  'one lucky medicine': { india: -0.5, copies: -2, ownNew: -2, elsewhere: -0.5, research: -6, problems: 0.3, hiding: 0.1 },
  'cutting corners': { india: -2.5, copies: -6, ownNew: -7, elsewhere: -2, research: -30, problems: 3.2, hiding: 1 },
  'new medicines on the way': { india: 0.5, copies: 1, ownNew: 13, elsewhere: 1, research: 26, problems: -0.4, hiding: 0 },
  'cleaning up': { india: 0.5, copies: 1.5, ownNew: 2, elsewhere: 0.5, research: 5, problems: -0.8, hiding: 0 },
}

// A company that is cleaning up starts out with plenty to clean.
const messy: Health = { india: -2, copies: -5, ownNew: -5, elsewhere: -2, research: -20, problems: 2.8, hiding: 0.5 }

const firstStory: Record<PharmaStory, number> = {
  steady: 28, 'one lucky medicine': 20, 'cutting corners': 20, 'new medicines on the way': 18, 'cleaning up': 14,
}
const nextStory: Record<PharmaStory, Partial<Record<PharmaStory, number>>> = {
  steady: { steady: 34, 'one lucky medicine': 22, 'cutting corners': 24, 'new medicines on the way': 20 },
  'one lucky medicine': { steady: 45, 'new medicines on the way': 30, 'cutting corners': 25 },
  'cutting corners': { 'cleaning up': 65, 'cutting corners': 20, steady: 15 },
  'new medicines on the way': { steady: 65, 'one lucky medicine': 20, 'new medicines on the way': 15 },
  'cleaning up': { steady: 60, 'new medicines on the way': 25, 'one lucky medicine': 15 },
}

const DRIFT = 0.13 // how far the company moves towards its story each quarter
// Normal habits wander a little too, so a small change doesn't always mean trouble.
const WANDER: Health = { india: 0.22, copies: 0.35, ownNew: 0.5, elsewhere: 0.25, research: 1.3, problems: 0.08, hiding: 0 }
const healthParts = Object.keys(WANDER) as (keyof Health)[]

// What is left of each ₹1 of sales after making and selling the medicine. A medicine that
// nobody else sells earns the most.
export const KEEPS: Pace = { india: 0.31, copies: 0.28, biggest: 0.75, ownNew: 0.53, elsewhere: 0.27 }
const MATERIALS: Pace = { india: 0.25, copies: 0.37, biggest: 0.15, ownNew: 0.11, elsewhere: 0.37 }
const SEASONS = [0.985, 1.025, 1.015, 0.975] // people in India buy more medicine after the rains

const USUAL_PROBLEMS = 2.2 // found in a quarter at a well-run company
const inCrores = (dollars: number, rupee: number) => (dollars * rupee) / 10 // from millions of dollars

const lines = Object.keys(KEEPS) as (keyof Pace)[]
// Adds up every line of sales, each one times something.
const addLines = (sales: Pace, by: Pace) => lines.reduce((total, line) => total + sales[line] * by[line], 0)
const salesAt = (pace: Pace, rupee: number): Pace => ({
  india: pace.india, elsewhere: pace.elsewhere,
  copies: inCrores(pace.copies, rupee), biggest: inCrores(pace.biggest, rupee), ownNew: inCrores(pace.ownNew, rupee),
})
const total = (sales: Pace) => lines.reduce((all, line) => all + sales[line], 0)

// Makes every medicine company in the game. The same seed gives the same companies.
export function createPharmaCompanies(economy: Economy, seed: number, profiles = pharmaProfiles): PharmaCompany[] {
  const random: RandomSource = { randomState: seed ^ 0x71d4a2e9 }
  return profiles.map((profile) => createPharmaCompany(profile, economy, randomWhole(random, 0, 2 ** 31)))
}

// Makes a company that has already lived through the economy so far.
// Pass a story to choose it, for example in a test.
export function createPharmaCompany(profile: PharmaProfile, economy: Economy, seed: number, story?: PharmaStory): PharmaCompany {
  const random: RandomSource = { randomState: seed }
  const first = story ?? pickWeighted(random, firstStory)
  const normal: Health = {
    india: randomBetween(random, 6.5, 9.5), copies: randomBetween(random, 0, 5), ownNew: randomBetween(random, 6, 12),
    elsewhere: randomBetween(random, 5, 9), research: 100, problems: USUAL_PROBLEMS * randomBetween(random, 0.8, 1.2),
    hiding: randomBetween(random, 0, 0.1),
  }
  const character: Character = {
    health: normal, storyStrength: randomBetween(random, 0.6, 1.3), biggest: randomBetween(random, 12, 18),
  }
  const health = { ...normal }
  if (first === 'cleaning up') for (const part of healthParts) health[part] += messy[part]

  const vary = (amount: number) => amount * randomBetween(random, 0.93, 1.07)
  const copies = vary(profile.copies)
  const pace: Pace = {
    india: vary(profile.india), copies, biggest: (copies * character.biggest) / 100, ownNew: vary(profile.ownNew), elsewhere: vary(profile.elsewhere),
  }
  const revenue = Math.round(total(salesAt(pace, economy.quarters[0].rupee)))
  const unadmitted = Math.round(revenue * 0.12 * health.hiding)
  const usualProfit = revenue * 0.178
  const free = 100 - profile.promoters

  let company: PharmaCompany = {
    kind: 'pharma',
    symbol: profile.symbol,
    name: profile.name,
    profile,
    shares: profile.shares,
    bossStyle: nextRandom(random) < 0.5 ? 'plain' : 'proud',
    character,
    health,
    pace,
    usPrices: 1,
    stories: [{ story: first, startedAt: 0 }],
    storyQuartersLeft: randomWhole(random, 11, 17),
    opening: openIndustryAccounts({
      revenue, customerDays: profile.customerDays + (unadmitted * 91) / revenue, stockDays: 74, supplierDays: 40,
      plant: Math.round(revenue * 1.4), projects: Math.round(revenue * 0.32), debt: Math.round(revenue * randomBetween(random, 0.12, 0.35)),
      equity: Math.round(revenue * randomBetween(random, 3.9, 4.4)), shareCapital: profile.shares * 2,
    }),
    dividends: [roundToHalf((usualProfit * 4 * profile.payout) / 100 / profile.shares)],
    quarters: [],
    work: [],
    unadmitted: [unadmitted],
    writeOffs: [],
    failures: [],
    approvals: [],
    factoryCuts: [],
    copied: [],
    owners: [makeOwners(profile.promoters, free * randomBetween(random, 0.34, 0.42), free * randomBetween(random, 0.32, 0.38))],
    randomState: random.randomState,
  }
  for (let i = 0; i < economy.quarters.length; i++) company = addPharmaQuarter(company, economy)
  return company
}

// Returns a copy of the company with one more quarter. The economy must already have that
// quarter. The original isn't changed, so many futures can be tried from one moment.
export function addPharmaQuarter(company: PharmaCompany, economy: Economy): PharmaCompany {
  const index = company.quarters.length
  const now = economy.quarters[index]
  if (!now) throw new Error('Move the economy on before the company.')
  const before = economy.quarters[index - 1] ?? now
  const random: RandomSource = { randomState: company.randomState }
  const last = company.quarters.at(-1) ?? company.opening
  const { profile } = company

  // 1. When a story ends, another one quietly takes over.
  let { stories, storyQuartersLeft, character } = company
  const storyBefore = stories.at(-1)!.story
  if (storyQuartersLeft === 0) {
    stories = [...stories, { story: pickWeighted(random, nextStory[storyBefore]), startedAt: index }]
    storyQuartersLeft = randomWhole(random, 8, 16)
    character = { ...character, storyStrength: randomBetween(random, 0.6, 1.3) }
  }
  storyQuartersLeft--

  // 2. The company drifts towards where its story leads.
  const { story } = stories.at(-1)!
  const direction = directions[story]
  const health = { ...company.health }
  const normal = { ...character.health }
  for (const part of healthParts) {
    normal[part] += wobble(random, WANDER[part])
    const target = normal[part] + direction[part] * character.storyStrength
    health[part] += (target - health[part]) * DRIFT
  }
  normal.india = limit(normal.india, 6, 11)
  normal.copies = limit(normal.copies, -2, 7)
  normal.ownNew = limit(normal.ownNew, 5, 15)
  normal.elsewhere = limit(normal.elsewhere, 3.5, 11)
  normal.research = limit(normal.research, 92, 110)
  normal.problems = limit(normal.problems, 1.4, 3)
  health.problems = Math.max(0.3, health.problems)
  character = { ...character, health: normal }

  // 3. The factories. Inspectors visit, and whatever they find has to be fixed. The more
  //    problems are still open, the more likely it is that a visit goes badly.
  const was = company.work.at(-1)
  const open = was?.problems ?? Math.round(health.problems * 3)
  const isTrouble = nextRandom(random) < 0.014 + Math.max(0, open - 5) * 0.0055 && index > 0
  const cut = isTrouble ? randomBetween(random, 9, 17) : 0
  const found = Math.max(0, Math.round(health.problems + wobble(random, 0.9))) + (isTrouble ? randomWhole(random, 3, 6) : 0)
  const problems = Math.max(0, open + found - Math.round(open * 0.33))

  // 4. Asking for permission to sell copies in the US. Research done now is only useful
  //    later, and a company with dirty factories has to wait longer.
  const usualWaiting = 36 + 0.19 * profile.copies * (profile.research / 5)
  const waitingBefore = was?.waiting ?? Math.round(usualWaiting * (health.research / 100))
  const approved = Math.round(limit(waitingBefore * 0.07 * (1.15 - problems * 0.02) + wobble(random, 0.8), 0, waitingBefore))
  const asked = Math.round(Math.max(0, usualWaiting * 0.07 * (health.research / 100) ** 1.6 + wobble(random, 0.9)))
  const waiting = waitingBefore + asked - approved

  // 5. Sales. US prices of copies fall when the government there leans on them.
  const usPrices = (company.usPrices * (1 + now.medicinePrices / 400)) ** 0.97
  const priceChange = (usPrices / company.usPrices - 1) * 100
  const pace: Pace = {
    india: company.pace.india * (1 + (health.india + (now.inflation - 4) * 0.4) / 400),
    copies: company.pace.copies * (1 + (health.copies + (approved / (usualWaiting * 0.07) - 1) * 2) / 400 + priceChange / 100) * (1 - cut / 100),
    biggest: company.pace.biggest,
    ownNew: company.pace.ownNew * (1 + health.ownNew / 400),
    elsewhere: company.pace.elsewhere * (1 + health.elsewhere / 400 + (now.rupee / before.rupee - 1) * 0.5),
  }

  // 6. Its biggest copy. While few others are allowed to sell it, it can bring in a fortune.
  //    Then everyone may sell it, and the price collapses.
  const usualBiggest = (pace.copies * character.biggest) / 100
  const target = story === 'one lucky medicine' ? usualBiggest + pace.copies * 0.5 * character.storyStrength : usualBiggest
  pace.biggest += (target - pace.biggest) * (target > pace.biggest ? 0.17 : 0.5)
  const extraBefore = company.pace.biggest - (company.pace.copies * character.biggest) / 100
  const isCopied = storyBefore === 'one lucky medicine' && story !== storyBefore && extraBefore > usualBiggest * 0.7

  // 7. Now and then the US regulator says yes to an important new medicine.
  const rupee = (now.rupee + before.rupee) / 2
  const chance = nextRandom(random)
  const isApproval = chance < 0.045 * (health.research / 100) ** 1.5 && index > 0 && !isTrouble && !isCopied
  const revenueBefore = total(salesAt(pace, rupee))
  const gain = isApproval ? revenueBefore * randomBetween(random, 0.012, 0.022) : 0
  pace.ownNew += (gain * 10) / rupee

  const season = SEASONS[index % 4]
  const usual = salesAt(pace, rupee)
  const sales: Pace = {
    india: usual.india * season * (1 + wobble(random, 0.006)), copies: usual.copies * (1 + wobble(random, 0.012)),
    biggest: usual.biggest * (1 + wobble(random, 0.02)), ownNew: usual.ownNew * (1 + wobble(random, 0.01)),
    elsewhere: usual.elsewhere * (1 + wobble(random, 0.008)),
  }

  // 8. Pushing medicines onto shops counts as a sale today, and comes back later. Once the
  //    story changes, the company has to take them back.
  const tooLate = company.unadmitted.at(-1)!
  const pushed = Math.max(0, health.hiding) * 0.035
  const cleaningUp = direction.hiding < 0.5
  const returned = tooLate * (cleaningUp ? 0.35 : 0.05)
  const hidden = (sales.india + sales.copies) * pushed
  const unadmitted = Math.round(tooLate + hidden - returned)
  const writeOff = cleaningUp && returned > revenueBefore * 0.012 ? roundToTen(returned) : 0

  const real = total(sales)
  const income = {
    India: Math.round(sales.india * (1 + pushed)),
    'The US, copies of older medicines': Math.round(sales.copies * (1 + pushed) + sales.biggest),
    'The US, new medicines of our own': Math.round(sales.ownNew),
    'Other countries': Math.round(sales.elsewhere),
  }
  // A copy costs the same to make when its price falls.
  const volume: Pace = { ...sales, copies: sales.copies / usPrices }
  const running = addLines(volume, {
    india: 1 - KEEPS.india - MATERIALS.india, copies: 1 - KEEPS.copies - MATERIALS.copies, biggest: 1 - KEEPS.biggest - MATERIALS.biggest,
    ownNew: 1 - KEEPS.ownNew - MATERIALS.ownNew, elsewhere: 1 - KEEPS.elsewhere - MATERIALS.elsewhere,
  }) * (1 + wobble(random, 0.009)) * (1 + (health.problems - USUAL_PROBLEMS) * -0.004)
  const research = Math.round(((real - sales.biggest) * profile.research * health.research * (1 + wobble(random, 0.03))) / 10000)

  // 9. Building and testing. Now and then a medicine that cost a lot turns out not to work.
  const recently = company.failures.slice(-8).some((amount) => amount > 0)
  const isFailure = nextRandom(random) < 0.035 && index > 0 && !recently
  const failure = isFailure ? roundToTen(Math.min(real * randomBetween(random, 0.025, 0.06), last.sheet.projects * 0.3)) : 0
  const lost = Math.round(real * 0.004 * (1 + wobble(random, 0.2))) + failure
  const spending = Math.round(real * 0.056 * (0.5 + health.research / 200) * (1 + wobble(random, 0.07)))
  const finished = Math.round(Math.max(0, last.sheet.projects - failure - real * 0.1) * 0.2)
  const borrowed = Math.round(real * wobble(random, 0.006) - Math.max(0, last.sheet.debt - real * 0.15) * 0.05)

  // Pay goes up at the start of each financial year. The rest is advertising, travel and power.
  const isFirstQuarter = index % 4 === 0
  const staff = Math.round(running * (0.455 + (isFirstQuarter ? 0.012 : 0) + wobble({ randomState: random.randomState ^ 0x2c6e11b9 }, 0.006)))

  const quarter = runIndustryQuarter({
    income,
    costs: {
      'Ingredients and packing': Math.round(addLines(volume, MATERIALS) + hidden * 0.3),
      Staff: staff,
      'Research into new medicines': research,
      'Selling, and running the factories': Math.round(running) - staff,
      'Medicines sent back': Math.round(real * 0.004 + (writeOff || returned)),
    },
    lost, spending, finished, borrowed,
    oneOffGain: pickOneOffGain(),
    wearRate: 3.6,
    customerDays: profile.customerDays + wobble(random, 1.1) + (unadmitted * 91) / (real + hidden),
    stockDays: 74 + wobble(random, 1.1), supplierDays: 40 + wobble(random, 1),
    debtRate: now.interestRate + 1.2, interestToProjects: 5, savingsRate: 1 + now.interestRate * 0.9,
  }, last, dividendDue(company, index))

  const dollars = ((income['The US, copies of older medicines'] + income['The US, new medicines of our own']) * 10) / rupee
  const next: PharmaCompany = {
    ...company,
    character, health, pace, usPrices, stories, storyQuartersLeft,
    quarters: [...company.quarters, quarter],
    work: [...company.work, {
      dollars, biggestShare: (sales.biggest / inCrores(dollars, rupee)) * 100, rupee, waiting, approved, problems, research,
      luck: (pace.biggest - usualBiggest) * inCrores(1, rupee) * KEEPS.biggest,
      earning: addLines({ ...usual, biggest: inCrores(usualBiggest, rupee) }, KEEPS) - usual.copies * (1 / usPrices - 1) * (1 - KEEPS.copies),
    }],
    unadmitted: [...company.unadmitted, unadmitted],
    writeOffs: [...company.writeOffs, writeOff],
    failures: [...company.failures, failure],
    approvals: [...company.approvals, gain * KEEPS.ownNew * 4],
    factoryCuts: [...company.factoryCuts, cut],
    copied: [...company.copied, isCopied ? inCrores(extraBefore, rupee) * KEEPS.biggest : 0],
  }

  // 10. At the end of the year, the company decides its dividend.
  if (index % 4 === 3) {
    const { profit } = getIndustryYears(next).at(-1)!
    next.dividends = [...company.dividends, Math.max(0, roundToHalf(((profit / company.shares) * profile.payout) / 100))]
  }
  next.owners = index === 0 ? company.owners : [...company.owners, moveOwners(company.owners.at(-1)!, opinionOf(next), random)]
  next.randomState = random.randomState
  return next

  // Now and then the company sells a factory or an old brand.
  function pickOneOffGain(): number {
    const luck = nextRandom(random)
    const size = randomBetween(random, 0.06, 0.14)
    const lately = company.quarters.slice(-8).some((item) => item.oneOff > 0)
    if (lately || index === 0 || luck > 0.02 + health.hiding * 0.06) return 0
    return roundToTen(company.quarters.at(-1)!.operatingProfit * size)
  }
}

// What big investors think of the newest accounts.
function opinionOf({ quarters, work }: PharmaCompany): number {
  const yearAgo = Math.max(0, quarters.length - 5)
  return limit((quarters.at(-1)!.revenue / quarters[yearAgo].revenue - 1.1) * 4, -0.5, 0.5)
    + limit((work[yearAgo].problems - work.at(-1)!.problems) * 0.04, -0.4, 0.4)
}

// Adds up the work of four quarters. What is still waiting or broken comes from the last one.
export function addUpPharmaWork(four: PharmaWork[]): PharmaWork {
  const add = (pick: (work: PharmaWork) => number) => four.reduce((all, quarter) => all + pick(quarter), 0)
  const dollars = add((work) => work.dollars)
  return {
    ...four[3], dollars, approved: add((work) => work.approved), research: add((work) => work.research), rupee: add((work) => work.rupee) / 4,
    biggestShare: add((work) => work.biggestShare * work.dollars) / dollars,
  }
}

export const getPharmaWorkYears = ({ work }: PharmaCompany): PharmaWork[] =>
  Array.from({ length: Math.floor(work.length / 4) }, (_, y) => addUpPharmaWork(work.slice(y * 4, y * 4 + 4)))
