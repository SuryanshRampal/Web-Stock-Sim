// A group with three businesses: fuel, phones and shops. It has a hidden story, and works
// much like oilCompany.ts, with the same bookkeeping.
//
// The three are worth very different amounts. A good year for fuel comes and goes with the
// market, while phone customers who pay a little more every year are there to stay. So the
// same total profit can be worth a lot or a little, depending on who earned it.

import { groupProfiles, type EnergyProfile } from '../data/energyCompanies.ts'
import { dividendDue } from './dividends.ts'
import type { Economy } from './economy.ts'
import { getIndustryYears, openIndustryAccounts, runIndustryQuarter, type IndustryAccounts } from './industryAccounts.ts'
import { limit, roundToHalf, roundToTen } from './numbers.ts'
import { makeOwners, moveOwners, type Owners } from './owners.ts'
import { nextRandom, pickWeighted, randomBetween, randomWhole, wobble, type RandomSource } from './random.ts'

export type GroupStory = 'steady' | 'phones taking off' | 'too many shops' | 'borrowing to build' | 'tidying up'

// The hidden state of the company. Each number drifts a little every quarter.
interface Health {
  customers: number // growth in phone customers in a year, in percent
  bills: number // growth in what each phone customer pays, in percent
  newShops: number // growth in the number of shops, in percent
  shopSales: number // growth in the sales of each shop, in percent
  shopMargin: number // what the shops earn on every ₹100 of sales
  spending: number // on building things, where 100 is normal
  hiding: number // 0 to about 1. How much trouble it keeps quiet about.
}

interface Character {
  health: Health
  storyStrength: number
  payout: number // percent of profit paid as dividends
  fuelEdge: number // dollars a barrel it earns above or below other refineries
}

// What the three businesses did in a quarter.
export interface GroupWork {
  barrels: number // thousands of barrels of oil turned into fuel and plastics
  margin: number // dollars earned on each barrel, after paying for the oil
  usualMargin: number // the same in an ordinary market. Keep it from the player.
  rupee: number // rupees for one dollar
  marketOil: number // the world oil price at the end of the quarter
  oilOutlook: number // what investors expected oil to cost in the years ahead
  customers: number // phone customers, in lakhs
  bill: number // rupees that each one pays in a month
  shops: number
  fuelProfit: number // what each business earned before wear and tear, in crores
  phoneProfit: number
  shopProfit: number
}

export interface GroupCompany extends IndustryAccounts, RandomSource {
  kind: 'group'
  symbol: string
  size: number
  bossStyle: 'plain' | 'proud' // how the boss writes. It says nothing about how healthy the company is.
  character: Character
  health: Health
  market: number // dollars a barrel that refineries earn right now, above or below normal
  barrelPace: number // thousands of barrels in a quarter
  barrelCost: number // rupees to turn one barrel into fuel
  customers: number // lakhs
  bill: number // rupees a month
  shops: number
  salesPerShop: number // crores in an ordinary quarter
  stories: { story: GroupStory; startedAt: number }[] // oldest first. Keep these from the player.
  storyQuartersLeft: number
  work: GroupWork[] // one for each quarter
  unadmitted: number[] // crores that projects and stock are really worth less. The first is the opening amount. Keep it from the player.
  writeOffs: number[] // unusually large amounts given up on, one for each quarter. Usually 0.
  priceRises: number[] // percent that phone prices went up in one go. Usually 0.
  repairs: number[] // percent of its fuel lost to repairs at the refinery. Usually 0.
  owners: Owners[] // one for each quarter
}

// Where each story leads, as changes from what is normal for the company.
const nothing: Health = { customers: 0, bills: 0, newShops: 0, shopSales: 0, shopMargin: 0, spending: 0, hiding: 0 }
const directions: Record<GroupStory, Health> = {
  steady: nothing,
  'phones taking off': { ...nothing, customers: 2.5, bills: 8, spending: 8 },
  'too many shops': { ...nothing, newShops: 15, shopSales: -14, shopMargin: -2.4, spending: 12, hiding: 0.8 },
  'borrowing to build': { ...nothing, bills: -1.5, spending: 62, hiding: 1 },
  'tidying up': { ...nothing, newShops: -4, shopSales: 3, shopMargin: 0.4, spending: -22 },
}

// A company that is tidying up starts out stretched.
const stretched: Health = { customers: 0, bills: -2, newShops: 6, shopSales: -7, shopMargin: -1.2, spending: 25, hiding: 0.5 }

const firstStory: Record<GroupStory, number> = {
  steady: 28, 'phones taking off': 20, 'too many shops': 18, 'borrowing to build': 18, 'tidying up': 16,
}
const nextStory: Record<GroupStory, Partial<Record<GroupStory, number>>> = {
  steady: { steady: 34, 'phones taking off': 22, 'too many shops': 22, 'borrowing to build': 22 },
  'phones taking off': { steady: 60, 'borrowing to build': 25, 'too many shops': 15 },
  'too many shops': { 'tidying up': 75, 'too many shops': 25 },
  'borrowing to build': { 'tidying up': 70, steady: 30 },
  'tidying up': { steady: 65, 'phones taking off': 35 },
}

const USUAL_MARKET = 17.5 // dollars earned on a barrel in an ordinary market
const PRICE_RISE_CHANCE = 0.06 // per quarter
const REPAIR_CHANCE = 0.045
const DRIFT = 0.1 // how far the company moves towards its story each quarter
// Normal habits wander a little too, so a small change doesn't always mean trouble.
const WANDER: Health = { customers: 0.15, bills: 0.3, newShops: 0.4, shopSales: 0.35, shopMargin: 0.05, spending: 1.5, hiding: 0 }
const healthParts = Object.keys(WANDER) as (keyof Health)[]
// People buy most at festivals, in the third quarter.
const SHOP_SEASONS = [0.96, 0.98, 1.08, 0.98]

// Makes every group in the game. The same seed gives the same companies.
export function createGroups(economy: Economy, seed: number, profiles = groupProfiles): GroupCompany[] {
  const random: RandomSource = { randomState: seed ^ 0x6a09e667 }
  return profiles.map((profile) => createGroup(profile, economy, randomWhole(random, 0, 2 ** 31)))
}

// Makes a company that has already lived through the economy so far.
// Pass a story to choose it, for example in a test.
export function createGroup(profile: EnergyProfile, economy: Economy, seed: number, story?: GroupStory): GroupCompany {
  const random: RandomSource = { randomState: seed }
  const first = story ?? pickWeighted(random, firstStory)
  const normal: Health = {
    customers: randomBetween(random, 2, 4.5), bills: randomBetween(random, 5, 8), newShops: randomBetween(random, 4, 8),
    shopSales: randomBetween(random, 5, 8), shopMargin: randomBetween(random, 7.8, 9), spending: 100,
    hiding: randomBetween(random, 0, 0.1),
  }
  const character: Character = {
    health: normal,
    storyStrength: randomBetween(random, 0.6, 1.3),
    payout: randomBetween(random, 9, 13),
    fuelEdge: randomBetween(random, -1, 1),
  }
  const health = { ...normal }
  if (first === 'tidying up') for (const part of healthParts) health[part] += stretched[part]

  const { size, shares } = profile
  const { oil, rupee } = economy.quarters[0]
  const barrelPace = 160000 * size * randomBetween(random, 0.95, 1.05)
  const customers = 4500 * size * randomBetween(random, 0.95, 1.05)
  const bill = randomBetween(random, 178, 194)
  const shops = 17500 * size * randomBetween(random, 0.93, 1.07)
  const salesPerShop = randomBetween(random, 3.2, 3.6)
  const revenue = Math.round((barrelPace * (oil + USUAL_MARKET) * rupee) / 10000 + (customers * bill * 3) / 100 + shops * salesPerShop)
  const unadmitted = Math.round(9000 * size * health.hiding)
  const free = 100 - profile.promoters

  let company: GroupCompany = {
    kind: 'group',
    symbol: profile.symbol,
    name: profile.name,
    size,
    shares,
    bossStyle: nextRandom(random) < 0.5 ? 'plain' : 'proud',
    character,
    health,
    market: wobble(random, 1.2),
    barrelPace,
    barrelCost: randomBetween(random, 320, 350),
    customers,
    bill,
    shops,
    salesPerShop,
    stories: [{ story: first, startedAt: 0 }],
    storyQuartersLeft: randomWhole(random, 11, 17),
    opening: openIndustryAccounts({
      revenue, customerDays: 9, stockDays: 46, supplierDays: 52,
      plant: Math.round(690000 * size), projects: Math.round(170000 * size) + unadmitted,
      debt: Math.round(300000 * size * randomBetween(random, 0.85, 1.15)),
      equity: Math.round(720000 * size * randomBetween(random, 0.96, 1.04)), shareCapital: shares * 10,
    }),
    dividends: [roundToHalf((62000 * size * character.payout) / 100 / shares)],
    quarters: [],
    work: [],
    unadmitted: [unadmitted],
    writeOffs: [],
    priceRises: [],
    repairs: [],
    owners: [makeOwners(profile.promoters, free * randomBetween(random, 0.4, 0.46), free * randomBetween(random, 0.3, 0.36))],
    randomState: random.randomState,
  }
  for (let i = 0; i < economy.quarters.length; i++) company = addGroupQuarter(company, economy)
  return company
}

// Returns a copy of the company with one more quarter. The economy must already have that
// quarter. The original isn't changed, so many futures can be tried from one moment.
export function addGroupQuarter(company: GroupCompany, economy: Economy): GroupCompany {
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
  const { story } = stories.at(-1)!
  const direction = directions[story]
  const health = { ...company.health }
  const normal = { ...character.health }
  for (const part of healthParts) {
    normal[part] += wobble(random, WANDER[part])
    const target = normal[part] + direction[part] * character.storyStrength
    health[part] += (target - health[part]) * DRIFT
  }
  normal.customers = limit(normal.customers, 1.5, 5.5)
  normal.bills = limit(normal.bills, 4, 9)
  normal.newShops = limit(normal.newShops, 2, 10)
  normal.shopSales = limit(normal.shopSales, 4, 9)
  normal.shopMargin = limit(normal.shopMargin, 7.3, 9.5)
  normal.spending = limit(normal.spending, 85, 115)
  character = { ...character, health: normal }
  const rupee = (now.rupee + before.rupee) / 2
  const oil = (now.oil + before.oil) / 2

  // 3. Fuel. What refineries earn goes up and down with the world market, not with anything
  //    the company does. When oil gets dearer during the quarter, the oil it bought earlier
  //    was a bargain. Now and then part of the refinery has to stop for repairs.
  const market = company.market * 0.72 + wobble(random, 1.15) + (now.worldGrowth - before.worldGrowth) * 0.5
  const stockGain = (now.oil - before.oil) * 0.05
  const usualMargin = USUAL_MARKET + character.fuelEdge
  const isRepair = nextRandom(random) < REPAIR_CHANCE && index > 0
  const repair = isRepair ? randomBetween(random, 10, 20) : 0
  const barrelPace = company.barrelPace * (1 + 0.8 / 400)
  const barrels = Math.round(barrelPace * (1 - repair / 100) * (1 + wobble(random, 0.008)))
  const margin = usualMargin + market + stockGain
  const barrelCost = company.barrelCost * (1 + now.inflation / 400)
  const fuelSold = Math.round((barrels * (oil + margin) * rupee) / 10000)
  const oilBought = Math.round((barrels * oil * rupee) / 10000)
  const refining = Math.round((barrelPace * barrelCost * (1 + wobble(random, 0.01))) / 10000)

  // 4. Phones. Prices creep up as people choose bigger plans, and sometimes jump in one go.
  //    The same chance, whatever the story.
  const isRise = nextRandom(random) < PRICE_RISE_CHANCE && index > 0 && !isRepair
    && !company.priceRises.slice(-4).some((rise) => rise > 0)
  const priceRise = isRise ? randomBetween(random, 5, 9) : 0
  const bill = company.bill * (1 + (health.bills - 1.2) / 400 + priceRise / 100)
  const customers = company.customers * (1 + health.customers / 400 - priceRise * 0.0006)
  const phoneSold = Math.round((((company.customers + customers) / 2) * bill * 3) / 100)
  const phoneCosts = Math.round(phoneSold * (0.478 - (health.bills - 5.5) * 0.004 + wobble(random, 0.002)))

  // 5. Shops. Opening many new ones makes sales grow, even when each shop sells less.
  const shops = company.shops * (1 + health.newShops / 400)
  const shopMood = 1 + ((now.growth + before.growth) / 2 - 7) * 0.006
  const salesPerShop = company.salesPerShop * (1 + health.shopSales / 400)
  const shopSold = Math.round(shops * salesPerShop * SHOP_SEASONS[index % 4] * shopMood * (1 + wobble(random, 0.006)))
  const goods = Math.round(shopSold * (0.775 + wobble(random, 0.001)))
  const shopCosts = shopSold - goods - Math.round((shopSold * (health.shopMargin + wobble(random, 0.08))) / 100)

  // 6. Trouble it keeps quiet about: goods that nobody wants, and projects that cost more
  //    than they will ever earn. Once the story changes, it has to admit the losses.
  const tooLate = company.unadmitted.at(-1)!
  const hidden = 5500 * size * Math.max(0, health.hiding)
  const cleaningUp = direction.hiding < 0.5
  const admitted = tooLate * (cleaningUp ? 0.3 : 0.02)
  const unadmitted = Math.round(tooLate + hidden - admitted)
  const writeOff = cleaningUp && admitted > 5000 * size ? roundToTen(admitted) : 0
  const lost = writeOff || Math.round(admitted)
  const troubleInShops = story === 'too many shops' || (story === 'tidying up' && stories.at(-2)?.story !== 'borrowing to build')

  // 7. Building, and the loans that pay for it. Projects take years to finish, and they take
  //    longer still for a company that has started too many.
  const spending = Math.round(28500 * size * (1 + 0.014 * index) * (health.spending / 100) * (1 + wobble(random, 0.05)))
  const ready = Math.max(0, last.sheet.projects - tooLate - 25000 * size)
  const finished = Math.round(ready * limit(0.17 - (health.spending - 100) * 0.0009, 0.07, 0.2))
  const savings = last.sheet.cash + last.sheet.investments
  const borrowed = Math.round(limit((185000 * size * (1 + 0.012 * index) - savings) * 0.3, -last.sheet.debt * 0.05, 40000 * size))

  const quarter = runIndustryQuarter({
    income: { 'Fuel and plastics': fuelSold, 'Phone network': phoneSold, Shops: shopSold },
    costs: {
      'Oil bought for the refinery': oilBought,
      'Goods bought for the shops': goods,
      'Running the refinery': refining,
      'Running the phone network': phoneCosts,
      'Running the shops': shopCosts,
    },
    lost, spending, finished, borrowed,
    oneOffGain: pickOneOffGain(),
    wearRate: 1.78,
    customerDays: 9 + wobble(random, 0.4),
    // Goods that nobody wants pile up in the stock.
    stockDays: 46 + (troubleInShops ? (unadmitted / last.sheet.equity) * 520 : 0) + wobble(random, 0.9),
    supplierDays: 52 + wobble(random, 1.2),
    debtRate: now.interestRate + 1.5,
    interestToProjects: limit(14 + Math.max(0, health.spending - 100) * 0.55, 8, 60),
    savingsRate: 1.2 + now.interestRate * 0.95,
  }, last, dividendDue(company, index))

  const next: GroupCompany = {
    ...company,
    character, health, market, barrelPace, barrelCost, customers, bill, shops, salesPerShop, stories, storyQuartersLeft,
    quarters: [...company.quarters, quarter],
    work: [...company.work, {
      barrels, margin, usualMargin, rupee, marketOil: now.oil, oilOutlook: now.oilOutlook,
      customers: Math.round(customers), bill, shops: Math.round(shops),
      fuelProfit: fuelSold - oilBought - refining, phoneProfit: phoneSold - phoneCosts, shopProfit: shopSold - goods - shopCosts,
    }],
    unadmitted: [...company.unadmitted, unadmitted],
    writeOffs: [...company.writeOffs, writeOff],
    priceRises: [...company.priceRises, priceRise],
    repairs: [...company.repairs, repair],
  }

  // 8. At the end of the year, the company decides its dividend.
  if (index % 4 === 3) {
    const { profit } = getIndustryYears(next).at(-1)!
    next.dividends = [...company.dividends, Math.max(0, roundToHalf(((profit / company.shares) * character.payout) / 100))]
  }
  next.owners = index === 0 ? company.owners : [...company.owners, moveOwners(company.owners.at(-1)!, opinionOf(next), random)]
  next.randomState = random.randomState
  return next

  // Now and then the group sells a small business it doesn't need.
  function pickOneOffGain(): number {
    const chance = nextRandom(random)
    const gain = randomBetween(random, 0.08, 0.2)
    const recently = company.quarters.slice(-8).some((item) => item.oneOff > 0)
    if (recently || index === 0 || chance > 0.02 + health.hiding * 0.07) return 0
    return roundToTen(company.quarters.at(-1)!.operatingProfit * gain)
  }
}

// What big investors think of the newest accounts.
function opinionOf({ quarters, work }: GroupCompany): number {
  const index = quarters.length - 1
  const yearAgo = Math.max(0, index - 4)
  const steady = (i: number) => work[i].phoneProfit + work[i].shopProfit
  const debt = (i: number) => quarters[i].sheet.debt / quarters[i].sheet.equity
  return limit((steady(index) / steady(yearAgo) - 1.1) * 3, -0.6, 0.6) - limit((debt(index) - debt(yearAgo)) * 4, -0.4, 0.4)
}

// Adds up the work of four quarters. Amounts held at a date are the newest ones.
export function addUpGroupWork(four: GroupWork[]) {
  const add = (key: keyof GroupWork) => four.reduce((total, quarter) => total + quarter[key], 0)
  return {
    ...four[3],
    barrels: add('barrels'), margin: add('margin') / 4, rupee: add('rupee') / 4, bill: add('bill') / 4,
    fuelProfit: add('fuelProfit'), phoneProfit: add('phoneProfit'), shopProfit: add('shopProfit'),
  }
}

export const getGroupWorkYears = ({ work }: GroupCompany) =>
  Array.from({ length: Math.floor(work.length / 4) }, (_, y) => addUpGroupWork(work.slice(y * 4, y * 4 + 4)))
