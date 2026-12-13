// An IT company with a hidden story. It works much like bank.ts: the story decides where
// the company is slowly heading, the world economy pushes on it along the way, and
// itAccounts.ts turns the result into full accounts. The player never sees the story.
//
// New deals fill the order book, and the order book slowly turns into revenue. So when a
// company stops winning work, its revenue and profit still look fine for some quarters.

import { itProfiles, type ItProfile } from '../data/itCompanies.ts'
import { dividendDue } from './bankAccounts.ts'
import { NORMAL_WORLD_GROWTH, type Economy } from './economy.ts'
import { getItYears, itRatios, openItAccounts, runItQuarter, type ItAccounts } from './itAccounts.ts'
import { makeOwners, moveOwners, type Owners } from './owners.ts'
import { nextRandom, pickWeighted, randomBetween, randomWhole, wobble, type RandomSource } from './random.ts'

export type ItStory = 'steady' | 'leaning on one client' | 'quietly losing work' | 'turning around'

// The hidden state of the company. Each number drifts a little every quarter.
interface Health {
  growth: number // how fast its new deals would make it grow in a year, in percent
  clientShare: number // percent of revenue from its biggest client
  busy: number // percent of its people working for a client
  leaving: number // percent of its people who leave in a year
  margin: number // operating profit it manages to earn, as a percent of revenue
  hiding: number // 0 to about 1. How early it counts work as done.
}

// What makes this company different from others with the same story.
interface Character {
  health: Health // what is normal for this company
  storyStrength: number
  orderYears: number // how many years of work its order book usually holds
  payout: number // percent of profit paid as dividends
  billDays: number
  unbilledDays: number
  nextNine: number // percent of revenue from its second to tenth biggest clients
}

export interface ItCompany extends ItAccounts, RandomSource {
  kind: 'it'
  symbol: string
  bossStyle: 'plain' | 'proud' // how the boss writes. It says nothing about how healthy the company is.
  industries: Record<string, number> // which industries its clients are in, in percent
  regions: Record<string, number> // where its clients are, in percent
  character: Character
  health: Health
  pace: number // millions of dollars of work it can really do in a quarter
  workPerPerson: number // millions of dollars that one busy person brings in each quarter
  pay: number // lakhs of rupees for each person in a quarter
  stories: { story: ItStory; startedAt: number }[] // oldest first. Keep these from the player.
  storyQuartersLeft: number
  unadmitted: number[] // millions of dollars counted too early. The first is the opening amount. Keep it from the player.
  writeOffs: number[] // crores of such work the company has given up on, one for each quarter. Usually 0.
  bigDeals: number[] // millions of dollars from one unusually big deal, one for each quarter. Usually 0.
  owners: Owners[] // one for each quarter
}

// Where each story leads, as changes from what is normal for the company.
const directions: Record<ItStory, Health> = {
  steady: { growth: 0, clientShare: 0, busy: 0, leaving: 0, margin: 0, hiding: 0 },
  'leaning on one client': { growth: 6, clientShare: 15, busy: 1, leaving: 1.5, margin: -0.5, hiding: 0.15 },
  'quietly losing work': { growth: -12, clientShare: 2, busy: 3, leaving: 6, margin: -2.5, hiding: 1 },
  'turning around': { growth: 1.5, clientShare: -1, busy: 0, leaving: -1, margin: 0.5, hiding: 0 },
}

// A company that is turning around starts out in trouble.
const trouble: Health = { growth: -9, clientShare: 2, busy: -2, leaving: 6, margin: -4, hiding: 0.5 }

const firstStory: Record<ItStory, number> = {
  steady: 32, 'leaning on one client': 24, 'quietly losing work': 22, 'turning around': 22,
}
const nextStory: Record<ItStory, Partial<Record<ItStory, number>>> = {
  steady: { steady: 40, 'leaning on one client': 30, 'quietly losing work': 30 },
  'leaning on one client': { steady: 50, 'quietly losing work': 50 },
  'quietly losing work': { 'turning around': 70, 'quietly losing work': 30 },
  'turning around': { steady: 80, 'quietly losing work': 20 },
}

// Plain bad luck: any company's biggest client can cut back without a warning. It happens
// more often when that client is a very large part of the company, and it hurts more too.
const CLIENT_CUT_CHANCE = 0.012
const CHANCE_PER_SHARE = 0.005 // added for every percent of revenue above 8

const BIG_DEAL_CHANCE = 0.13
const DRIFT = 0.1 // how far the company moves towards its story each quarter
const CATCH_UP = 0.35 // how fast the work being done follows the order book
// Every company's normal habits wander a little too, so a small change doesn't always mean trouble.
const WANDER: Health = { growth: 0.5, clientShare: 0.25, busy: 0.2, leaving: 0.5, margin: 0.12, hiding: 0 }
// Clients close for holidays in the third quarter. Pay rises mostly come in the first.
const SEASONS = { work: [0.004, 0.004, -0.01, 0.002], payRise: [0.5, 0.2, 0.15, 0.15] }

const healthParts = Object.keys(WANDER) as (keyof Health)[]
const limit = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

// Makes every IT company in the game. The same seed gives the same companies.
export function createItCompanies(economy: Economy, seed: number, profiles = itProfiles): ItCompany[] {
  const random: RandomSource = { randomState: seed ^ 0x1f83d9ab }
  return profiles.map((profile) => createItCompany(profile, economy, randomWhole(random, 0, 2 ** 31)))
}

// Makes a company that has already lived through the economy so far.
// Pass a story to choose it, for example in a test.
export function createItCompany(profile: ItProfile, economy: Economy, seed: number, story?: ItStory): ItCompany {
  const random: RandomSource = { randomState: seed }
  const first = story ?? pickWeighted(random, firstStory)
  const normal: Health = {
    growth: randomBetween(random, 4, 8.5),
    clientShare: randomBetween(random, 5, 10),
    busy: randomBetween(random, 82.5, 86),
    leaving: randomBetween(random, 11.5, 15.5),
    margin: profile.margin + randomBetween(random, -1.5, 1.5),
    hiding: randomBetween(random, 0, 0.12),
  }
  const character: Character = {
    health: normal,
    storyStrength: randomBetween(random, 0.5, 1.3),
    orderYears: randomBetween(random, 1.35, 1.8),
    payout: randomBetween(random, 66, 80),
    billDays: randomBetween(random, 60, 72),
    unbilledDays: randomBetween(random, 14, 22),
    nextNine: randomBetween(random, 15, 22),
  }
  const health = { ...normal }
  if (first === 'turning around') for (const part of healthParts) health[part] += trouble[part]
  // This client is already taking more work when the accounts begin.
  if (first === 'leaning on one client') Object.assign(health, { growth: health.growth + 3, clientShare: health.clientShare + 2 })

  const { rupee } = economy.quarters[0]
  const revenue = Math.round((profile.revenue * randomBetween(random, 0.92, 1.08)) / 4)
  const pace = (revenue / rupee) * 10
  const workPerPerson = randomBetween(random, 0.0145, 0.0172)
  const people = Math.round(pace / workPerPerson / (health.busy / 100) / 10) * 10
  const costs = Math.round(revenue * (1 - health.margin / 100))
  const unadmitted = Math.round(pace * health.hiding * 0.05)

  const banks = randomWhole(random, 28, 38)
  const shops = randomWhole(random, 14, 19)
  const factories = randomWhole(random, 12, 18)
  const america = randomWhole(random, 50, 62)
  const europe = randomWhole(random, 22, 30)
  const free = 100 - profile.promoters

  let company: ItCompany = {
    kind: 'it',
    symbol: profile.symbol,
    name: profile.name,
    shares: profile.shares,
    bossStyle: nextRandom(random) < 0.5 ? 'plain' : 'proud',
    industries: {
      'Banks and insurers': banks,
      'Shops and consumer brands': shops,
      'Factories and carmakers': factories,
      'Health, technology and others': 100 - banks - shops - factories,
    },
    regions: { 'North America': america, Europe: europe, 'India and the rest of the world': 100 - america - europe },
    character,
    health,
    pace,
    workPerPerson,
    pay: (revenue * (1 - health.margin / 100 - subcontractorShare(health) / 100 - otherCostShare(health) / 100) * 100) / people,
    stories: [{ story: first, startedAt: 0 }],
    storyQuartersLeft: randomWhole(random, 11, 17),
    opening: openItAccounts({
      orderBook: Math.round(pace * 4 * character.orderYears * (first === 'turning around' ? 0.96 : 1)),
      people, revenue, costs,
      billDays: character.billDays,
      unbilledDays: character.unbilledDays + (unadmitted / pace) * 91,
      fixed: Math.round(revenue * 0.42),
      equity: Math.round(revenue * 4 * randomBetween(random, 0.48, 0.6)),
      shareCapital: profile.shares,
    }),
    dividends: [roundToHalf((revenue * 4 * health.margin * 0.0076 * character.payout) / 100 / profile.shares)],
    quarters: [],
    unadmitted: [unadmitted],
    writeOffs: [],
    bigDeals: [],
    owners: [makeOwners(profile.promoters, free * randomBetween(random, 0.36, 0.46), free * randomBetween(random, 0.2, 0.3))],
    randomState: random.randomState,
  }
  for (let i = 0; i < economy.quarters.length; i++) company = addItQuarter(company, economy)
  return company
}

// Busy teams and empty desks both mean hiring more outside help.
const subcontractorShare = (health: Health) => 7 + (health.busy - 84) * 0.3 + (health.leaving - 13) * 0.1
const otherCostShare = (health: Health) => 11.2 + (health.leaving - 13) * 0.08 // finding and training people costs money

// Returns a copy of the company with one more quarter. The economy must already have that
// quarter. The original isn't changed, so many futures can be tried from one moment.
export function addItQuarter(company: ItCompany, economy: Economy): ItCompany {
  const index = company.quarters.length
  const now = economy.quarters[index]
  if (!now) throw new Error('Move the economy on before the company.')
  const before = economy.quarters[index - 1] ?? now
  const random: RandomSource = { randomState: company.randomState }
  const season = index % 4
  const last = company.quarters.at(-1) ?? company.opening

  // 1. When a story ends, another one quietly takes over.
  let { stories, storyQuartersLeft, character } = company
  if (storyQuartersLeft === 0) {
    const story = pickWeighted(random, nextStory[stories.at(-1)!.story])
    stories = [...stories, { story, startedAt: index }]
    storyQuartersLeft = randomWhole(random, 8, 16)
    character = { ...character, storyStrength: randomBetween(random, 0.5, 1.3) }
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
  normal.growth = limit(normal.growth, 2, 10)
  normal.clientShare = limit(normal.clientShare, 4, 12)
  normal.busy = limit(normal.busy, 81, 87)
  normal.leaving = limit(normal.leaving, 9, 18)
  character = { ...character, health: normal }

  // 3. The work already agreed decides how much is done this quarter.
  const turnover = 1 / (4 * character.orderYears) // the part of the order book finished in a normal quarter
  const ready = last.orderBook * turnover
  const pace = company.pace * (1 + CATCH_UP * (ready / company.pace - 1)) * (1 + wobble(random, 0.004))

  // 4. New deals. Clients sign fewer of them when the world economy is slow.
  const wantedGrowth = health.growth + worldEffect(now.worldGrowth, before.worldGrowth)
  const usualDeals = pace * (1 + wantedGrowth / 400 / turnover)
  const bigDealSize = usualDeals * randomBetween(random, 0.1, 0.2)
  const bigDeal = nextRandom(random) < BIG_DEAL_CHANCE ? Math.round(bigDealSize) : 0
  const ordinaryDeals = usualDeals * (1 - BIG_DEAL_CHANCE * 0.15) * (1 + wobble(random, 0.06))

  // 5. The biggest client may cut back, which empties part of the order book.
  const cutChance = CLIENT_CUT_CHANCE + Math.max(0, health.clientShare - 8) * CHANCE_PER_SHARE
  const cutPart = randomBetween(random, 0.3, 0.6) // how much of its work the client stops
  const isCut = nextRandom(random) < cutChance && index > 0
  const cancelled = isCut ? Math.round((last.orderBook * health.clientShare * cutPart) / 100) : 0
  if (isCut) health.clientShare *= 1 - cutPart

  // 6. A company that hides its problems counts some work before clients agree to pay for
  //    it. Once the story changes, it has to give up on that work. Small amounts get sorted
  //    out quietly, with no loss.
  const tooEarly = company.unadmitted.at(-1)!
  const countedEarly = pace * Math.max(0, health.hiding) * 0.014
  const cleaningUp = direction.hiding < 0.5
  const givenUp = tooEarly * (cleaningUp ? 0.35 : 0.02)
  const unadmitted = tooEarly + countedEarly - givenUp
  const rupee = (now.rupee + before.rupee) / 2
  const writeOff = cleaningUp && givenUp > pace * 0.006 ? Math.round((givenUp * rupee) / 100) * 10 : 0
  const dollarRevenue = Math.round(pace * (1 + SEASONS.work[season]) + countedEarly)

  // 7. The people. Nobody is fired, so the company can only shrink as fast as people leave.
  const margin = recentMargin(company)
  const workPerPerson = company.workPerPerson * (1 + 0.0105 + limit((health.margin - margin) * 0.0035, -0.012, 0.012))
  const left = Math.round((last.people * (health.leaving + wobble(random, 0.5))) / 400)
  const people = Math.max(last.people - left, Math.round(pace / workPerPerson / (health.busy / 100)))
  const busy = limit((pace / workPerPerson / people) * 100, 60, 95)
  const payRise = (5.6 + (now.inflation - 4) * 0.4 + (health.leaving - 13) * 0.2) * SEASONS.payRise[season]
  // About two fifths of the pay goes to people abroad, so a weaker rupee makes it dearer.
  const pay = company.pay * (1 + payRise / 100) * (1 + 0.4 * (now.rupee / before.rupee - 1))

  const quarter = runItQuarter({
    rupee, dollarRevenue, cancelled, people, left, pay, busy,
    newDeals: Math.round(ordinaryDeals) + bigDeal,
    subcontractors: subcontractorShare(health) + wobble(random, 0.1),
    otherCosts: otherCostShare(health) + wobble(random, 0.15),
    unpaidCharge: Math.round((dollarRevenue * rupee * 0.0015) / 10) + writeOff,
    billDays: character.billDays + health.hiding * 4 + wobble(random, 0.8),
    unbilledDays: character.unbilledDays + (unadmitted / pace) * 91 + wobble(random, 0.5),
    biggestClient: health.clientShare + wobble(random, 0.1),
    topTen: health.clientShare + character.nextNine + wobble(random, 0.15),
    interestRate: 3.2 + now.interestRate * 0.6,
    oneOffGain: pickOneOffGain(),
  }, last, dividendDue(company, index))

  const next: ItCompany = {
    ...company,
    character, health, pace, workPerPerson, pay, stories, storyQuartersLeft,
    unadmitted: [...company.unadmitted, unadmitted],
    writeOffs: [...company.writeOffs, writeOff],
    bigDeals: [...company.bigDeals, bigDeal],
    quarters: [...company.quarters, quarter],
  }

  // 8. At the end of the year, the company decides its dividend.
  if (season === 3) {
    const { profit } = getItYears(next).at(-1)!
    next.dividends = [...company.dividends, Math.max(0, roundToHalf(((profit / company.shares) * character.payout) / 100))]
  }
  const owners = index === 0 ? company.owners[0] : moveOwners(company.owners.at(-1)!, opinionOf(next), random)
  next.owners = index === 0 ? [owners] : [...company.owners, owners]
  next.randomState = random.randomState
  return next

  // Now and then a company sells an office building. One that wants to look better does it
  // more often, but healthy ones do it too.
  function pickOneOffGain(): number {
    const chance = nextRandom(random)
    const size = randomBetween(random, 0.08, 0.16)
    const recently = company.quarters.slice(-8).some((item) => item.oneOff > 0)
    if (recently || index === 0 || chance > 0.02 + health.hiding * 0.07) return 0
    return Math.round((company.quarters.at(-1)!.operatingProfit * size) / 10) * 10
  }
}

// How much a fast or slow world economy changes the deals an IT company wins, as growth in
// percentage points.
export const worldEffect = (now: number, before: number) => ((now + before) / 2 - NORMAL_WORLD_GROWTH) * 2.4

// Operating profit over the last year, as a percent of revenue.
function recentMargin(company: ItCompany): number {
  const year = company.quarters.slice(-4)
  if (year.length === 0) return company.health.margin
  const add = (amount: (quarter: (typeof year)[number]) => number) => year.reduce((total, quarter) => total + amount(quarter), 0)
  return (add((q) => q.operatingProfit + q.unpaidCharge) / add((q) => q.revenue)) * 100
}

// What big investors think of the newest accounts.
function opinionOf({ quarters, opening, shares }: ItCompany): number {
  const index = quarters.length - 1
  const yearAgo = Math.max(0, index - 4)
  const growth = (quarters[index].dollarRevenue / quarters[yearAgo].dollarRevenue - 1) * 100
  const marginAt = (i: number) => itRatios(quarters[i], quarters[i - 1] ?? opening, shares, 4).margin
  return limit((growth - 5) / 12, -0.6, 0.6) + limit((marginAt(index) - marginAt(yearAgo)) * 0.12, -0.4, 0.4)
}

function roundToHalf(value: number): number {
  return Math.round(value * 2) / 2
}
