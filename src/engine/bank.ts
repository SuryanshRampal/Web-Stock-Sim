// A bank with a hidden story. The story decides where the bank is slowly heading,
// the economy pushes on it along the way, and bankAccounts.ts turns the result into
// full accounts. The player only ever sees the accounts, never the story.

import { bankProfiles, type BankProfile } from '../data/banks.ts'
import {
  dividendDue, getYears, openAccounts, ratios, runQuarter, type Accounts, type Assumptions,
} from './bankAccounts.ts'
import type { Economy, EconomyQuarter } from './economy.ts'
import { nextRandom, pickWeighted, randomBetween, randomWhole, wobble, type RandomSource } from './random.ts'

export type BankStory = 'steady' | 'growing too fast' | 'quietly weakening' | 'recovering'

// The hidden state of the bank. Each number drifts a little every quarter.
interface Health {
  appetite: number // how much faster than the economy it wants to lend, in percentage points
  badLending: number // percent of loans that would go bad in a normal year
  cover: number // money set aside, as a percent of bad loans
  unsecured: number // personal loans and cards, as a percent of all loans
  loansToDeposits: number
  lowCostShare: number // current and savings accounts, as a percent of deposits
  hiding: number // 0 to about 1. How slow it is to admit that loans have gone bad.
}

// What makes this bank different from others with the same story.
interface Character {
  health: Health // what is normal for this bank
  storyStrength: number // how far its stories go. Some fast growers are only a bit too fast.
  pricing: number // charges a little more or less for loans
  fees: number
  costs: number
  payout: number // percent of profit paid as dividends
  latePayers: number // percent of loans whose owners usually pay a little late
}

// Who owns the shares, in percent. The four always add up to 100.
export interface Owners {
  promoters: number
  foreign: number
  indianFunds: number
  public: number
}

export interface Bank extends Accounts, RandomSource {
  symbol: string
  bossStyle: 'plain' | 'proud' // how the boss writes. It says nothing about how healthy the bank is.
  loanMix: Record<string, number> // how loans other than personal loans and cards are split, in percent
  character: Character
  health: Health
  loanRate: number // the Reserve Bank's rate as it has reached loans so far
  depositRate: number // the same for fixed deposits, which are slower to change
  stories: { story: BankStory; startedAt: number }[] // oldest first. Keep these from the player.
  storyQuartersLeft: number
  unadmitted: number[] // crores of loans that have really gone bad, but aren't counted yet. The first is the opening amount.
  lateLoans: number[] // crores of loans with late payments that aren't counted as bad, one for each quarter
  bigFailures: number[] // crores lent to a large borrower that suddenly failed, one for each quarter. Usually 0.
  owners: Owners[] // one for each quarter
}

// Where each story leads, as changes from what is normal for the bank.
const directions: Record<BankStory, Health> = {
  steady: { appetite: 0, badLending: 0, cover: 0, unsecured: 0, loansToDeposits: 0, lowCostShare: 0, hiding: 0 },
  'growing too fast': { appetite: 11, badLending: 1.3, cover: -13, unsecured: 12, loansToDeposits: 8, lowCostShare: -8, hiding: 0.5 },
  'quietly weakening': { appetite: 1, badLending: 1.5, cover: -13, unsecured: 3, loansToDeposits: 2, lowCostShare: -4, hiding: 1 },
  recovering: { appetite: -1, badLending: -0.1, cover: 1, unsecured: -2, loansToDeposits: -1, lowCostShare: 1, hiding: 0 },
}

// A recovering bank starts out in trouble.
const trouble: Health = {
  appetite: -6, badLending: 1.6, cover: -18, unsecured: 4, loansToDeposits: 4, lowCostShare: -5, hiding: 0.6,
}

const firstStory: Record<BankStory, number> = {
  steady: 30, 'growing too fast': 25, 'quietly weakening': 22, recovering: 23,
}
// What can happen when a story ends. Fast growth often ends badly, but not always.
const nextStory: Record<BankStory, Partial<Record<BankStory, number>>> = {
  steady: { steady: 40, 'growing too fast': 35, 'quietly weakening': 25 },
  'growing too fast': { steady: 35, 'quietly weakening': 65 },
  'quietly weakening': { recovering: 70, 'quietly weakening': 30 },
  recovering: { steady: 80, 'quietly weakening': 20 },
}

// Plain bad luck: the chance each quarter that one large borrower fails. Any bank can be
// hit, and nothing in its accounts gives a warning.
const BIG_FAILURE_CHANCE = 0.02

const DRIFT = 0.1 // how far the bank moves towards its story each quarter
// Every bank's normal habits wander a little too, so a small change doesn't always mean trouble.
const WANDER: Health = {
  appetite: 0.4, badLending: 0.04, cover: 0.9, unsecured: 0.35, loansToDeposits: 0.35, lowCostShare: 0.4, hiding: 0,
}
// Small changes that come round every year: banks push hard to finish the year well.
const SEASONS = { growth: [-2.6, 0, 0.8, 2.6], badLoans: [0.1, 0, -0.04, -0.1], cleanUp: [-3, -1, 1, 6], fees: [-0.05, -0.01, 0.01, 0.07] }

const healthParts = Object.keys(directions.steady) as (keyof Health)[]
const limit = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

// Makes every bank in the game, each with its own story. The same seed gives the same banks.
export function createBanks(economy: Economy, seed: number, profiles = bankProfiles): Bank[] {
  const random: RandomSource = { randomState: seed }
  return profiles.map((profile) => createBank(profile, economy, randomWhole(random, 0, 2 ** 31)))
}

// Makes a bank that has already lived through the economy so far.
// Pass a story to choose it, for example in a test.
export function createBank(profile: BankProfile, economy: Economy, seed: number, story?: BankStory): Bank {
  const random: RandomSource = { randomState: seed }
  const first = story ?? pickWeighted(random, firstStory)
  const normal: Health = {
    appetite: randomBetween(random, -2, 2.5),
    badLending: randomBetween(random, 1.2, 1.65),
    cover: randomBetween(random, 70, 79),
    unsecured: randomBetween(random, 8, 16),
    loansToDeposits: randomBetween(random, 81, 86),
    lowCostShare: randomBetween(random, 37, 45),
    hiding: randomBetween(random, 0, 0.15),
  }
  const character: Character = {
    health: normal,
    storyStrength: randomBetween(random, 0.5, 1.3),
    pricing: randomBetween(random, -0.12, 0.18),
    fees: randomBetween(random, 0.92, 1.1),
    costs: randomBetween(random, 40, 44.5),
    payout: randomBetween(random, 18, 27),
    latePayers: randomBetween(random, 0.35, 1.15),
  }
  const health = { ...normal }
  if (first === 'recovering') for (const part of healthParts) health[part] += trouble[part]
  // A fast grower is already speeding up when the accounts begin.
  if (first === 'growing too fast') health.appetite += 4

  const loans = Math.round((profile.loans * randomBetween(random, 0.88, 1.12)) / 100) * 100
  const badLoans = Math.round((loans * health.badLending * (first === 'recovering' ? 1.35 : 1.1)) / 100)
  const equity = Math.round(loans * randomBetween(random, 0.132, 0.15) * (first === 'recovering' ? 0.88 : 1))

  const companies = randomWhole(random, 24, 34)
  const smallBusinesses = randomWhole(random, 18, 26)
  const vehicles = randomWhole(random, 10, 16)
  const promoters = nextRandom(random) < 0.5 ? 0 : randomBetween(random, 12, 26)
  const foreign = randomBetween(random, 30, 44)
  const indianFunds = randomBetween(random, 20, 28)

  let bank: Bank = {
    symbol: profile.symbol,
    name: profile.name,
    shares: profile.shares,
    bossStyle: nextRandom(random) < 0.5 ? 'plain' : 'proud',
    loanMix: {
      'Home loans': 100 - companies - smallBusinesses - vehicles,
      'Vehicle loans': vehicles,
      'Small businesses': smallBusinesses,
      Companies: companies,
    },
    character,
    health,
    loanRate: economy.quarters[0].interestRate,
    depositRate: economy.quarters[0].interestRate,
    stories: [{ story: first, startedAt: 0 }],
    storyQuartersLeft: randomWhole(random, 12, 18),
    opening: openAccounts({
      loans,
      badLoans,
      setAside: Math.round((badLoans * health.cover) / 100),
      equity,
      borrowings: Math.round(loans * randomBetween(random, 0.13, 0.16)),
      fixed: Math.round(loans * 0.0126),
      shareCapital: profile.shares,
      loansToDeposits: health.loansToDeposits,
      lowCostShare: health.lowCostShare,
    }),
    dividends: [roundToHalf(((equity / profile.shares) * 0.15 * character.payout) / 100)],
    quarters: [],
    unadmitted: [Math.round((loans * health.hiding * 0.9) / 100)],
    lateLoans: [],
    bigFailures: [],
    owners: [makeOwners(promoters, foreign * (1 - promoters / 100), indianFunds)],
    randomState: random.randomState,
  }
  for (let i = 0; i < economy.quarters.length; i++) bank = addBankQuarter(bank, economy)
  return bank
}

// Returns a copy of the bank with one more quarter. The economy must already have that
// quarter. The original isn't changed, so many futures can be tried from one moment.
export function addBankQuarter(bank: Bank, economy: Economy): Bank {
  const index = bank.quarters.length
  const now = economy.quarters[index]
  if (!now) throw new Error('Move the economy on before the bank.')
  const before = economy.quarters[index - 1] ?? now
  const random: RandomSource = { randomState: bank.randomState }
  const season = index % 4

  // 1. When a story ends, another one quietly takes over.
  let { stories, storyQuartersLeft, character } = bank
  if (storyQuartersLeft === 0) {
    const story = pickWeighted(random, nextStory[stories.at(-1)!.story])
    stories = [...stories, { story, startedAt: index }]
    storyQuartersLeft = randomWhole(random, 8, 16)
    character = { ...character, storyStrength: randomBetween(random, 0.5, 1.3) }
  }
  storyQuartersLeft--

  // 2. The bank drifts towards where its story leads.
  const direction = directions[stories.at(-1)!.story]
  const health = { ...bank.health }
  const normal = { ...character.health }
  for (const part of healthParts) {
    normal[part] += wobble(random, WANDER[part])
    const target = normal[part] + direction[part] * character.storyStrength
    health[part] += (target - health[part]) * DRIFT
  }
  normal.cover = limit(normal.cover, 66, 82)
  normal.badLending = limit(normal.badLending, 1, 1.9)
  character = { ...character, health: normal }

  // 3. Interest rates reach loans quickly, and fixed deposits slowly.
  const loanRate = bank.loanRate + (now.interestRate - bank.loanRate) * 0.45
  const depositRate = bank.depositRate + (now.interestRate - bank.depositRate) * 0.2

  // A slow economy and high interest rates make it harder for everyone to repay.
  const strain = (7 - (now.growth + before.growth) / 2) * 0.16 + (loanRate - 5.75) * 0.09

  // 4. Work out the accounts.
  const last = bank.quarters.at(-1) ?? bank.opening
  let unadmitted = bank.unadmitted.at(-1)!
  const bigFailure = pickBigFailure()
  const assumptions = makeAssumptions()
  const quarter = runQuarter(assumptions, last, dividendDue(bank, index))
  const next: Bank = {
    ...bank,
    character, health, loanRate, depositRate, stories, storyQuartersLeft,
    unadmitted: [...bank.unadmitted, unadmitted],
    quarters: [...bank.quarters, quarter],
  }

  // Every bank has some customers who pay late. Loans it should have called bad hide among them.
  const lateShare = character.latePayers + health.badLending * 0.2 + strain * 0.5 + wobble(random, 0.09)
  const usuallyLate = (quarter.grossLoans * Math.max(0.2, lateShare)) / 100
  next.lateLoans = [...bank.lateLoans, Math.round(usuallyLate + unadmitted)]

  next.bigFailures = [...bank.bigFailures, bigFailure]

  // 5. At the end of the year, the bank decides its dividend. It pays nothing after a loss.
  if (season === 3) {
    const profit = getYears(next).at(-1)!.profit
    const dividend = roundToHalf(((profit / bank.shares) * character.payout) / 100)
    next.dividends = [...bank.dividends, Math.max(0, dividend)]
  }
  const owners = moveOwners(next, now, random)
  next.owners = index === 0 ? [owners] : [...bank.owners, owners]
  next.randomState = random.randomState
  return next

  function makeAssumptions(): Assumptions {
    // A bank that lends badly is hurt more by a hard economy.
    const goneBad =
      (health.badLending + strain * (health.badLending / 1.4) + SEASONS.badLoans[season]) *
      (1 + wobble(random, 0.035))

    // A bank that hides its problems only admits some of them now. The rest pile up, and
    // come out quickly once the story changes, for example when a new boss takes over.
    const delayed = goneBad * limit(health.hiding * 0.5, 0, 0.6)
    const admitted = unadmitted * (direction.hiding > 0 ? 0.06 : 0.35)
    unadmitted += (delayed * last.grossLoans) / 400 - admitted
    const newBadLoans = goneBad - delayed + ((admitted + bigFailure) / last.grossLoans) * 400

    // A bank that is short of its own money has to lend more slowly.
    const core = (last.sheet.equity / last.grossLoans) * 100
    const room = limit((core - 7) / 4, 0, 1)
    const wanted =
      (now.growth + now.inflation) * 0.8 + 2.5 + health.appetite + SEASONS.growth[season] + wobble(random, 0.9)
    const loanGrowth = limit(3 + (wanted - 3) * room, -4, 34)

    const lowCostShare = health.lowCostShare + (season === 3 ? 0.5 : 0) + wobble(random, 0.15)
    const costs = character.costs - index * 0.06 + (season === 3 ? 0.5 : 0) + wobble(random, 0.2)
    return {
      loanGrowth,
      unsecuredShare: limit(health.unsecured, 3, 40),
      loanYield: loanRate + 2.35 + character.pricing + health.unsecured * 0.055,
      depositCost: costOfDeposits(depositRate, lowCostShare),
      lowCostShare,
      loansToDeposits: limit(health.loansToDeposits + wobble(random, 0.2), 70, 94),
      fees: character.fees + health.unsecured * 0.012 - 0.15 + SEASONS.fees[season],
      costToIncome: limit(costs, 34, 50),
      newBadLoans: Math.max(0.5, newBadLoans),
      recovered: 51 - health.hiding * 12 + SEASONS.cleanUp[season],
      writtenOff: 38 + health.hiding * 25 + SEASONS.cleanUp[season],
      cover: limit(health.cover + wobble(random, 0.2), 40, 88),
      oneOffGain: pickOneOffGain(),
      bondYield: 4.6 + depositRate * 0.38,
      borrowingCost: depositRate + 1,
    }
  }

  function pickBigFailure(): number {
    const happens = nextRandom(random) < BIG_FAILURE_CHANCE
    const size = randomBetween(random, 0.35, 0.75) * (bank.loanMix.Companies / 29)
    return happens ? Math.round((last.grossLoans * size) / 1000) * 10 : 0
  }

  // Now and then a bank sells a stake in another business. A bank that wants to look
  // better does it more often, but healthy banks do it too.
  function pickOneOffGain(): number {
    const chance = nextRandom(random)
    const size = randomBetween(random, 0.1, 0.2)
    const recently = bank.quarters.slice(-8).some((quarter) => quarter.oneOff > 0)
    if (recently || index === 0 || chance > 0.02 + health.hiding * 0.07) return 0
    return Math.round((bank.quarters.at(-1)!.beforeProvisions * size) / 10) * 10
  }
}

// Savings accounts always pay about the same, and current accounts pay nothing.
// Fixed deposits follow the Reserve Bank, so a bank with few of them has cheaper money.
function costOfDeposits(depositRate: number, lowCostShare: number): number {
  const savings = lowCostShare * 0.71
  return ((100 - lowCostShare) * (depositRate + 0.5) + savings * 2.9) / 100
}

// Big investors can only judge what is in the accounts, just like the player.
// Foreign investors react more, and Indian funds often take the other side.
function moveOwners(bank: Bank, now: EconomyQuarter, random: RandomSource): Owners {
  const last = bank.owners.at(-1)!
  const index = bank.quarters.length - 1
  if (index === 0) return last
  const ratiosAt = (i: number) =>
    ratios(bank.quarters[i], bank.quarters[i - 1] ?? bank.opening, bank.shares, 4)
  const latest = ratiosAt(index)
  const yearAgo = ratiosAt(Math.max(0, index - 4))

  const opinion =
    limit((latest.returnOnEquity - 15) / 10, -0.5, 0.5) -
    limit((latest.netBadLoans - yearAgo.netBadLoans) * 2, -0.6, 0.6) +
    (now.growth - 7) * 0.1
  const move = opinion * 0.6 + wobble(random, 0.25)
  const foreign = limit(last.foreign + move, 8, 60)
  const indianFunds = limit(last.indianFunds - (foreign - last.foreign) * 0.65 + wobble(random, 0.12), 8, 40)
  return makeOwners(last.promoters, foreign, indianFunds)
}

// Rounded to one decimal, with the public holding whatever is left.
function makeOwners(promoters: number, foreign: number, indianFunds: number): Owners {
  const [a, b, c] = [promoters, foreign, indianFunds].map((share) => Math.round(share * 10))
  return { promoters: a / 10, foreign: b / 10, indianFunds: c / 10, public: (1000 - a - b - c) / 10 }
}

function roundToHalf(value: number): number {
  return Math.round(value * 2) / 2
}

