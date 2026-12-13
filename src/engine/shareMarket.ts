// The share market, one trading day at a time. A share's price comes from two things:
//
// - Belief: what investors think the share is worth. It jumps when results come out,
//   because the price already includes what people expected. Good results that were
//   expected change little, and good results that disappoint push the price down.
// - Mood: fear and excitement, which pull the price away for a while. Part of it is
//   shared by the whole market, and part belongs to each share.

import type { Bank } from './bank.ts'
import type { EconomyQuarter, Surprise } from './economy.ts'
import { nextRandom, randomBetween, randomWhole, wobble, type RandomSource } from './random.ts'
import { ordinaryProfit, publishedWorth, realWorth } from './shareValue.ts'

export const DAYS_PER_QUARTER = 62
export const DAYS_PER_YEAR = DAYS_PER_QUARTER * 4

export interface Share {
  symbol: string
  belief: number // rupees
  mood: number // 0.1 means the price is about 10% above what investors believe it is worth
  lean: number // how much belief will shift before the next results, as investors learn from the last ones
  prices: number[] // one for each day
  forecasts: number[] // the profit analysts expected for each quarter, in crores
  worth: number[] // the real worth at each results day. Keep this from the player.
}

export interface ShareMarket extends RandomSource {
  mood: number // the whole market's mood
  push: number // news that is still sinking in
  newsDay: number // the day of this quarter when any surprise in the economy becomes news
  trend: number // where the index would be without any mood
  index: number[] // the whole market's level, one for each day
  shares: Share[]
  surprises: { day: number; surprise: Surprise }[] // when each one became news, oldest first
}

// How much each surprise moves the whole market in total, in percent.
const marketReaction: Record<Surprise, number> = {
  'oil spike': -10,
  'oil slump': 4,
  'world slowdown': -13,
  'spending boom': 5,
  'poor monsoon': -4,
  'good monsoon': 3,
}

const INDEX_START = 19000
const INSIGHT = 0.3 // how much investors know beyond the published accounts
const CATCH_UP = 0.85 // how far belief moves on results day. The rest takes longer to sink in.
const LEARNING = 0.7 // how much of one surprise investors expect to see again next time
const BIGGEST_LEAN = 0.05 // one shock doesn't teach them much, because it may just be bad luck
const BIGGEST_SURPRISE = 0.28 // even shocking results rarely move a big bank more than this in one day
const OVERDO = 0.12 // a surprise also moves the mood, so prices often go a little too far
const ANALYST_SKILL = 0.3 // 0 would be a guess from the past, 1 would be knowing the answer

// What investors think a share is worth, once results are out.
function investorsView(bank: Bank, interestRate: number): number {
  const published = publishedWorth(bank, interestRate)
  const real = realWorth(bank, interestRate)
  return published ** (1 - INSIGHT) * real ** INSIGHT
}

// Opens the market, on the day the banks' first results are published.
export function openMarket(banks: Bank[], interestRate: number, seed: number): ShareMarket {
  const random: RandomSource = { randomState: seed }
  const mood = wobble(random, 0.03)
  const shares = banks.map((bank): Share => {
    const belief = investorsView(bank, interestRate)
    const ownMood = wobble(random, 0.04)
    return {
      symbol: bank.symbol, belief, mood: ownMood, lean: 0, forecasts: [bank.quarters[0].profit],
      prices: [belief * Math.exp(mood + ownMood)], worth: [realWorth(bank, interestRate)],
    }
  })
  return {
    mood, push: 0, newsDay: 0, trend: INDEX_START, index: [INDEX_START * Math.exp(mood)], shares, surprises: [],
    randomState: random.randomState,
  }
}

// Starts a new quarter: analysts make their forecasts, and the date of any big news is
// set. "coming" is how each bank will look when the quarter is over.
export function startQuarter(market: ShareMarket, coming: Bank[]): ShareMarket {
  const random: RandomSource = { randomState: market.randomState }
  const newsDay = randomWhole(random, 4, DAYS_PER_QUARTER - 12)
  const shares = market.shares.map((share, i) => ({
    ...share, forecasts: [...share.forecasts, forecastProfit(coming[i], random)],
  }))
  return { ...market, newsDay, shares, randomState: random.randomState }
}

// Analysts start from the same quarter last year and assume recent growth will continue.
// They also hear a little about how the quarter is really going, but never about bad luck.
function forecastProfit(coming: Bank, random: RandomSource): number {
  const index = coming.quarters.length - 1
  const actual = ordinaryProfit(coming, index)
  let guess = ordinaryProfit(coming, index - 1)
  if (index >= 4) {
    const recent = index >= 5 ? ordinaryProfit(coming, index - 1) / ordinaryProfit(coming, index - 5) - 1 : 0.12
    const growth = Math.min(0.35, Math.max(-0.2, recent * 0.6 + 0.12 * 0.4))
    guess = ordinaryProfit(coming, index - 4) * (1 + growth)
  }
  const forecast = guess * (1 - ANALYST_SKILL) + actual * ANALYST_SKILL
  return Math.round((forecast * (1 + wobble(random, 0.012))) / 10) * 10
}

// One trading day. "before" and "coming" are the economy last quarter and this quarter.
export function addDay(
  market: ShareMarket, day: number, banks: Bank[], before: EconomyQuarter, coming: EconomyQuarter,
): ShareMarket {
  const random: RandomSource = { randomState: market.randomState }

  // Big news arrives on its day, then takes a couple of weeks to sink in fully.
  let push = market.push
  let { surprises } = market
  if (day === market.newsDay && coming.surprise) {
    surprises = [...surprises, { day: market.index.length, surprise: coming.surprise }]
    push += (marketReaction[coming.surprise] / 100) * randomBetween(random, 0.6, 1.4)
  }
  const sinking = push * 0.16
  push -= sinking

  // Moods wander, and slowly drift back to calm.
  const mood = market.mood * (1 - 1 / 85) + sinking + busyDay(random, 0.0075)

  // The market grows with the economy, and is worth less when interest rates rise.
  const yearlyGrowth = (coming.growth + coming.inflation) / 100
  const rateEffect = ((coming.interestRate - before.interestRate) * -0.035) / DAYS_PER_QUARTER
  const trend = market.trend * (1 + yearlyGrowth / DAYS_PER_YEAR + rateEffect)

  const shares = market.shares.map((share, i): Share => {
    const { sheet, unsecured, grossLoans } = banks[i].quarters.at(-1)!
    // If all goes as expected, the bank's own money grows a little every day.
    const growth = (share.forecasts.at(-1)! * 0.78) / sheet.equity / DAYS_PER_QUARTER
    const belief = share.belief * (1 + growth + rateEffect + share.lean / DAYS_PER_QUARTER)
    const ownMood = share.mood * (1 - 1 / 55) + busyDay(random, 0.0095)
    // Banks with many personal loans swing more with the market.
    const swing = Math.min(1.4, Math.max(0.85, 0.85 + (unsecured / grossLoans) * 1.6))
    const price = belief * Math.exp(mood * swing + ownMood)
    return { ...share, belief, mood: ownMood, prices: [...share.prices, price] }
  })
  const index = [...market.index, trend * Math.exp(mood)]
  return { ...market, push, mood, trend, index, shares, surprises, randomState: random.randomState }
}

// Results day. Investors compare what they believed with what the accounts now say.
export function publishResults(market: ShareMarket, banks: Bank[], interestRate: number): ShareMarket {
  const shares = market.shares.map((share, i): Share => {
    const gap = Math.log(investorsView(banks[i], interestRate) / share.belief)
    const surprise = limit(gap, BIGGEST_SURPRISE)
    return {
      ...share,
      belief: share.belief * Math.exp(surprise * CATCH_UP),
      mood: share.mood + surprise * OVERDO,
      lean: limit((share.lean + surprise) * LEARNING, BIGGEST_LEAN),
      worth: [...share.worth, realWorth(banks[i], interestRate)],
    }
  })
  return { ...market, shares }
}

// Keeps a number between -most and +most.
const limit = (value: number, most: number) => Math.min(most, Math.max(-most, value))

// Most days are quiet. About one in thirty is much wilder.
function busyDay(random: RandomSource, size: number): number {
  const wild = nextRandom(random) < 0.035
  return wobble(random, size) * (wild ? 2.6 : 1)
}

// How much a share moves when the whole market moves, measured from the last year of
// prices. 1 means it moves with the market, and 1.3 means it swings 30% more.
export function measureBeta(prices: number[], index: number[]): number {
  const changes = (values: number[]) =>
    values.slice(-DAYS_PER_YEAR - 1).map((value, i, all) => (i === 0 ? 0 : value / all[i - 1] - 1)).slice(1)
  const share = changes(prices)
  const market = changes(index)
  const mean = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length
  const [shareMean, marketMean] = [mean(share), mean(market)]
  const together = mean(share.map((value, i) => (value - shareMean) * (market[i] - marketMean)))
  const alone = mean(market.map((value) => (value - marketMean) ** 2))
  return together / alone
}
