// A company that pumps oil and gas, with a hidden story. It works much like itCompany.ts:
// the story decides where the company is slowly heading, the oil price pushes on it along
// the way, and industryAccounts.ts turns the result into full accounts.
//
// Every barrel can only be sold once. A company that doesn't find new oil as fast as it
// pumps the old can still report good profits for years, while the ground is emptying.

import { oilProfiles, type EnergyProfile } from '../data/energyCompanies.ts'
import { dividendDue } from './dividends.ts'
import type { Economy } from './economy.ts'
import { getIndustryYears, openIndustryAccounts, runIndustryQuarter, type IndustryAccounts } from './industryAccounts.ts'
import { limit, roundToHalf, roundToTen } from './numbers.ts'
import { makeOwners, moveOwners, type Owners } from './owners.ts'
import { nextRandom, pickWeighted, randomBetween, randomWhole, wobble, type RandomSource } from './random.ts'

export type OilStory = 'steady' | 'fields running dry' | 'building a new field' | 'cutting waste'

// The hidden state of the company. Each number drifts a little every quarter.
interface Health {
  replaced: number // new oil and gas found, as a percent of what was pumped
  growth: number // how fast the amount it pumps is growing in a year, in percent
  cost: number // running costs, where 100 is normal for this company
  spending: number // on new equipment, where 100 is normal
  hiding: number // 0 to about 1. How long it keeps quiet about wells that found nothing.
}

// What makes this company different from others with the same story.
interface Character {
  health: Health
  storyStrength: number
  payout: number // percent of profit paid as dividends
  reserveYears: number // how long its oil and gas would normally last
}

// What came out of the ground in a quarter, and what it was sold for.
export interface OilWork {
  oil: number // thousands of barrels
  gas: number // millions of cubic metres
  oilPrice: number // dollars received for a barrel
  gasPrice: number // rupees received for a cubic metre
  rupee: number // rupees for one dollar
  marketOil: number // the world oil price at the end of the quarter
  oilOutlook: number // what investors expected oil to cost in the years ahead
  pumped: number // oil and gas together, in millions of barrels
  found: number // new oil and gas, in millions of barrels
  reserves: number // oil and gas still in the ground that it can sell, in millions of barrels
  wells: number // drilled to look for oil
  goodWells: number // the ones that found some
  waiting: number // crores spent on wells that haven't been called good or dry yet
}

export interface OilCompany extends IndustryAccounts, RandomSource {
  kind: 'oil'
  symbol: string
  size: number
  bossStyle: 'plain' | 'proud' // how the boss writes. It says nothing about how healthy the company is.
  character: Character
  health: Health
  oilPace: number // thousands of barrels it can pump in a quarter
  gasPace: number // millions of cubic metres
  costPerBarrel: number // rupees to pump one barrel, at normal health
  stories: { story: OilStory; startedAt: number }[] // oldest first. Keep these from the player.
  storyQuartersLeft: number
  openingReserves: number
  work: OilWork[] // one for each quarter
  unadmitted: number[] // crores spent on dry wells that it hasn't admitted. The first is the opening amount. Keep it from the player.
  writeOffs: number[] // unusually large amounts given up on, one for each quarter. Usually 0.
  bigFinds: number[] // millions of barrels from one unusually big find. Usually 0.
  outputCuts: number[] // percent of its oil lost to trouble at a field. Usually 0.
  owners: Owners[] // one for each quarter
}

// Where each story leads, as changes from what is normal for the company.
const directions: Record<OilStory, Health> = {
  steady: { replaced: 0, growth: 0, cost: 0, spending: 0, hiding: 0 },
  'fields running dry': { replaced: -78, growth: -1, cost: 13, spending: -12, hiding: 1 },
  'building a new field': { replaced: 25, growth: 8, cost: -3, spending: 55, hiding: 0.1 },
  'cutting waste': { replaced: 8, growth: 1, cost: -9, spending: -5, hiding: 0 },
}

// A company that is cutting waste starts out with too much of it.
const wasteful: Health = { replaced: -30, growth: -2.5, cost: 13, spending: 0, hiding: 0.4 }

const firstStory: Record<OilStory, number> = {
  steady: 32, 'fields running dry': 26, 'building a new field': 22, 'cutting waste': 20,
}
const nextStory: Record<OilStory, Partial<Record<OilStory, number>>> = {
  steady: { steady: 40, 'fields running dry': 34, 'building a new field': 26 },
  'fields running dry': { 'cutting waste': 55, 'building a new field': 20, 'fields running dry': 25 },
  'building a new field': { steady: 75, 'fields running dry': 25 },
  'cutting waste': { steady: 70, 'building a new field': 15, 'fields running dry': 15 },
}

const FIND_CHANCE = 0.055 // per quarter
const TROUBLE_CHANCE = 0.05
const DRIFT = 0.1 // how far the company moves towards its story each quarter
// Normal habits wander a little too, so a small change doesn't always mean trouble.
const WANDER: Health = { replaced: 2.2, growth: 0.15, cost: 0.6, spending: 1.2, hiding: 0 }
const healthParts = Object.keys(WANDER) as (keyof Health)[]

const GAS_TO_BARRELS = 0.0063 // millions of barrels of oil that hold as much energy as a million cubic metres of gas
const barrels = (oil: number, gas: number) => oil / 1000 + gas * GAS_TO_BARRELS

// ---------- Selling it ----------

export interface OilPrices {
  oilPrice: number
  gasPrice: number
  rupee: number
}

// The government sets the gas price. It follows oil, but only between a floor and a ceiling.
export const pricesFor = (oil: number, rupee: number): OilPrices =>
  ({ oilPrice: oil - 1.5, gasPrice: limit(oil * 0.085, 5.2, 7.2) * rupee * 0.0353, rupee })

export const EXTRA_TAX_ABOVE = 88 // dollars. The government takes half of anything above this.

// What an amount of oil and gas brings in, and what the government takes straight away. In crores.
export function sell(oil: number, gas: number, { oilPrice, gasPrice, rupee }: OilPrices) {
  const oilSold = Math.round((oil * oilPrice * rupee) / 10000)
  const gasSold = Math.round((gas * gasPrice) / 10)
  return {
    oilSold, gasSold,
    royalties: Math.round(oilSold * 0.19 + gasSold * 0.1),
    extraTax: Math.round((oil * Math.max(0, oilPrice - EXTRA_TAX_ABOVE) * 0.5 * rupee) / 10000),
  }
}

// ---------- The company ----------

// Makes every oil producer in the game. The same seed gives the same companies.
export function createOilCompanies(economy: Economy, seed: number, profiles = oilProfiles): OilCompany[] {
  const random: RandomSource = { randomState: seed ^ 0x3b7e1c55 }
  return profiles.map((profile) => createOilCompany(profile, economy, randomWhole(random, 0, 2 ** 31)))
}

// Makes a company that has already lived through the economy so far.
// Pass a story to choose it, for example in a test.
export function createOilCompany(profile: EnergyProfile, economy: Economy, seed: number, story?: OilStory): OilCompany {
  const random: RandomSource = { randomState: seed }
  const first = story ?? pickWeighted(random, firstStory)
  const normal: Health = {
    replaced: randomBetween(random, 88, 118), growth: randomBetween(random, -1, 2), cost: 100, spending: 100,
    hiding: randomBetween(random, 0, 0.12),
  }
  const character: Character = {
    health: normal,
    storyStrength: randomBetween(random, 0.6, 1.3),
    payout: randomBetween(random, 36, 50),
    reserveYears: randomBetween(random, 8, 11),
  }
  const health = { ...normal }
  if (first === 'cutting waste') for (const part of healthParts) health[part] += wasteful[part]

  const { size, shares } = profile
  const scale = size * randomBetween(random, 0.94, 1.06)
  const oilPace = 34000 * scale
  const gasPace = 5000 * scale * randomBetween(random, 0.85, 1.15)
  const { oil, rupee } = economy.quarters[0]
  const sold = sell(oilPace, gasPace, pricesFor(oil, rupee))
  const revenue = sold.oilSold + sold.gasSold
  const unadmitted = Math.round(1500 * size * health.hiding)
  const usualProfit = 10500 * size
  const free = 100 - profile.promoters

  let company: OilCompany = {
    kind: 'oil',
    symbol: profile.symbol,
    name: profile.name,
    size,
    shares,
    bossStyle: nextRandom(random) < 0.5 ? 'plain' : 'proud',
    character,
    health,
    oilPace,
    gasPace,
    costPerBarrel: randomBetween(random, 960, 1120),
    stories: [{ story: first, startedAt: 0 }],
    storyQuartersLeft: randomWhole(random, 11, 17),
    openingReserves: Math.round(barrels(oilPace, gasPace) * 4 * character.reserveYears * (first === 'cutting waste' ? 0.93 : 1)),
    opening: openIndustryAccounts({
      revenue, customerDays: 38, stockDays: 30, supplierDays: 28,
      plant: Math.round(158000 * size), projects: Math.round(34000 * size) + unadmitted,
      debt: Math.round(26000 * size * randomBetween(random, 0.7, 1.3)),
      equity: Math.round(278000 * size * randomBetween(random, 0.95, 1.05)), shareCapital: shares * 5,
    }),
    dividends: [roundToHalf((usualProfit * 4 * character.payout) / 100 / shares)],
    quarters: [],
    work: [],
    unadmitted: [unadmitted],
    writeOffs: [],
    bigFinds: [],
    outputCuts: [],
    owners: [makeOwners(profile.promoters, free * randomBetween(random, 0.18, 0.26), free * randomBetween(random, 0.34, 0.4))],
    randomState: random.randomState,
  }
  for (let i = 0; i < economy.quarters.length; i++) company = addOilQuarter(company, economy)
  return company
}

// Returns a copy of the company with one more quarter. The economy must already have that
// quarter. The original isn't changed, so many futures can be tried from one moment.
export function addOilQuarter(company: OilCompany, economy: Economy): OilCompany {
  const index = company.quarters.length
  const now = economy.quarters[index]
  if (!now) throw new Error('Move the economy on before the company.')
  const before = economy.quarters[index - 1] ?? now
  const random: RandomSource = { randomState: company.randomState }
  const last = company.quarters.at(-1) ?? company.opening
  const { size } = company

  // 1. When a story ends, another one quietly takes over.
  let { stories, storyQuartersLeft, character } = company
  if (storyQuartersLeft === 0) {
    const story = pickWeighted(random, nextStory[stories.at(-1)!.story])
    stories = [...stories, { story, startedAt: index }]
    storyQuartersLeft = randomWhole(random, 8, 16)
    character = { ...character, storyStrength: randomBetween(random, 0.6, 1.3) }
  }
  storyQuartersLeft--

  // 2. The company drifts towards where its story leads.
  const direction = directions[stories.at(-1)!.story]
  const health = { ...company.health }
  const normal = { ...character.health }
  for (const part of healthParts) {
    normal[part] += wobble(random, WANDER[part])
    const target = normal[part] + direction[part] * character.storyStrength
    health[part] += (target - health[part]) * DRIFT
  }
  normal.replaced = limit(normal.replaced, 80, 125)
  normal.growth = limit(normal.growth, -2, 3)
  normal.cost = limit(normal.cost, 92, 108)
  normal.spending = limit(normal.spending, 85, 115)
  character = { ...character, health: normal }

  // 3. How much it pumps. A company can keep emptying fields going for a while, and then
  //    they give less every year, whatever it does. A pump or a pipeline can also break without a warning.
  const reservesBefore = company.work.at(-1)?.reserves ?? company.openingReserves
  const yearsLeft = reservesBefore / (barrels(company.oilPace, company.gasPace) * 4)
  const emptying = limit((yearsLeft / character.reserveYears - 0.94) * 150, -15, 0)
  const growth = 1 + (health.growth + emptying) / 400
  const isTrouble = nextRandom(random) < TROUBLE_CHANCE && index > 0
  const cut = isTrouble ? randomBetween(random, 3.5, 7) : 0
  const oilPace = company.oilPace * growth * (1 - cut / 100)
  const gasPace = company.gasPace * growth
  const oil = Math.round(oilPace * (1 + wobble(random, 0.005)))
  const gas = Math.round(gasPace * (1 + wobble(random, 0.007)))

  // 4. Looking for more. Now and then it finds something big.
  const pumped = Math.round(barrels(oil, gas))
  const chance = nextRandom(random)
  const isFind = chance < (FIND_CHANCE * health.replaced) / 100 && index > 0 && !isTrouble
  const findSize = randomBetween(random, 0.03, 0.055)
  const bigFind = isFind ? Math.round(reservesBefore * findSize) : 0
  const found = Math.max(0, Math.round(pumped * (Math.max(12, health.replaced) / 100 - FIND_CHANCE * 1.9 + wobble(random, 0.07)))) + bigFind
  const wells = Math.max(3, Math.round((24 * Math.sqrt(size) * health.spending) / 100 + wobble(random, 1.5)))
  const goodWells = Math.round(limit(wells * (health.replaced / 260 + wobble(random, 0.03)), 1, wells - 1))

  // 5. Most wells find nothing, and their cost is a loss. A company that hides its problems
  //    says it is still checking them. Once the story changes, it has to admit the losses.
  const tooLate = company.unadmitted.at(-1)!
  const hidden = 900 * size * Math.max(0, health.hiding) * (now.rupee / 85)
  const cleaningUp = direction.hiding < 0.5
  const admitted = tooLate * (cleaningUp ? 0.35 : 0.02)
  const unadmitted = Math.round(tooLate + hidden - admitted)
  const writeOff = cleaningUp && admitted > 800 * size ? roundToTen(admitted) : 0
  const dryWells = 1500 * size * (now.rupee / 85) * (health.spending / 100) * (1.3 - health.replaced / 340) * (1 + wobble(random, 0.08))
  const lost = Math.round(Math.max(150 * size, dryWells - hidden) + (writeOff || admitted))

  // 6. Sales and costs.
  const rupee = (now.rupee + before.rupee) / 2
  const prices = pricesFor((now.oil + before.oil) / 2, rupee)
  const { oilSold, gasSold, royalties, extraTax } = sell(oil, gas, prices)
  const costPerBarrel = company.costPerBarrel * (1 + (now.inflation * 0.5) / 400)
  const running = (barrels(oilPace, gasPace) * costPerBarrel * (health.cost / 100) * (1 + cut / 100) * (1 + wobble(random, 0.012))) / 10

  // 7. Building. Projects take about two years to finish.
  const spending = Math.round(9600 * size * (now.rupee / 88) * (health.spending / 100) * (1 + wobble(random, 0.06)) * (1 + 0.004 * index))
  const projectsReady = last.sheet.projects - tooLate
  const finished = Math.round(Math.max(0, projectsReady - 6000 * size) * 0.2)

  // 8. It borrows when its savings run low, and pays loans back when it has plenty.
  const savings = last.sheet.cash + last.sheet.investments
  const borrowed = Math.round(limit((105000 * size - savings) * 0.12, -last.sheet.debt * 0.03, 6000 * size))

  const quarter = runIndustryQuarter({
    income: { 'Oil sold': oilSold, 'Gas sold': gasSold },
    costs: {
      'Royalties paid to the government': royalties,
      'Extra tax on expensive oil': extraTax,
      Staff: Math.round(running * 0.3),
      'Running the wells and pipelines': Math.round(running * 0.7),
    },
    lost, spending, finished, borrowed,
    oneOffGain: pickOneOffGain(),
    wearRate: 3.35,
    customerDays: 38 + wobble(random, 1.2), stockDays: 30 + wobble(random, 1), supplierDays: 28 + wobble(random, 1),
    debtRate: now.interestRate + 1.4, interestToProjects: 12, savingsRate: 1.2 + now.interestRate * 0.95,
  }, last, dividendDue(company, index))

  const next: OilCompany = {
    ...company,
    character, health, oilPace, gasPace, costPerBarrel, stories, storyQuartersLeft,
    quarters: [...company.quarters, quarter],
    work: [...company.work, {
      oil, gas, ...prices, marketOil: now.oil, oilOutlook: now.oilOutlook, pumped, found, reserves: reservesBefore + found - pumped, wells, goodWells,
      waiting: Math.round(2600 * size * (health.spending / 100)) + unadmitted,
    }],
    unadmitted: [...company.unadmitted, unadmitted],
    writeOffs: [...company.writeOffs, writeOff],
    bigFinds: [...company.bigFinds, bigFind],
    outputCuts: [...company.outputCuts, cut],
  }

  // 9. At the end of the year, the company decides its dividend.
  if (index % 4 === 3) {
    const { profit } = getIndustryYears(next).at(-1)!
    next.dividends = [...company.dividends, Math.max(0, roundToHalf(((profit / company.shares) * character.payout) / 100))]
  }
  next.owners = index === 0 ? company.owners : [...company.owners, moveOwners(company.owners.at(-1)!, opinionOf(next), random)]
  next.randomState = random.randomState
  return next

  // Now and then the company sells its share of a field.
  function pickOneOffGain(): number {
    const chance = nextRandom(random)
    const gain = randomBetween(random, 0.06, 0.14)
    const recently = company.quarters.slice(-8).some((item) => item.oneOff > 0)
    if (recently || index === 0 || chance > 0.02 + health.hiding * 0.06) return 0
    return roundToTen(company.quarters.at(-1)!.operatingProfit * gain)
  }
}

// What big investors think of the newest accounts.
function opinionOf({ work }: OilCompany): number {
  const now = work.at(-1)!
  const yearAgo = work.at(-5) ?? work[0]
  return limit((now.pumped / yearAgo.pumped - 1) * 5, -0.5, 0.5) + limit((now.marketOil / yearAgo.marketOil - 1) * 0.8, -0.5, 0.5)
}

// Adds up the work of four quarters. Prices are averages, and the reserves are the newest.
export function addUpOilWork(four: OilWork[], reservesBefore: number) {
  const add = (key: keyof OilWork) => four.reduce((total, quarter) => total + quarter[key], 0)
  return {
    ...four[3], reservesBefore,
    oil: add('oil'), gas: add('gas'), pumped: add('pumped'), found: add('found'), wells: add('wells'), goodWells: add('goodWells'),
    oilPrice: add('oilPrice') / 4, gasPrice: add('gasPrice') / 4, rupee: add('rupee') / 4,
  }
}
export type OilYearWork = ReturnType<typeof addUpOilWork>

export const getOilWorkYears = ({ work, openingReserves }: OilCompany): OilYearWork[] =>
  Array.from({ length: Math.floor(work.length / 4) }, (_, y) =>
    addUpOilWork(work.slice(y * 4, y * 4 + 4), y === 0 ? openingReserves : work[y * 4 - 1].reserves))
