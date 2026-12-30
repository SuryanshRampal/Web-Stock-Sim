// The share market, one trading day at a time. A share's price comes from three things:
//
// - Belief: what investors think the share is worth. It jumps when results come out,
//   because the price already includes what people expected. Good results that were
//   expected change little, and good results that disappoint push the price down.
//   Between results, part of the story slowly leaks out, so the price moves early.
// - The next dividend, a little more of it every day until it is paid. See dividends.ts.
// - Mood: fear and excitement, which pull the price away for a while. Part of it is
//   shared by the whole market, part by companies in the same business, and part belongs
//   to each share. Moods swing more in nervous times, which come after big news and take
//   weeks to calm down.
//
// "npm run check:prices" compares all this with real Indian shares.

import { DAYS_PER_QUARTER, DAYS_PER_YEAR } from './calendar.ts'
import {
  expectedGain, marketSwing, newsInQuarter, oilSwing, ordinaryProfit, publishedWorth, realWorth, type Company, type CompanyNews,
  type Kind,
} from './company.ts'
import { dividendInPrice } from './dividends.ts'
import type { EconomyQuarter, MedicineNews, Surprise } from './economy.ts'
import { nextRandom, randomBetween, randomWhole, wobble, type RandomSource } from './random.ts'

// Everything that can move a price. The simulator writes down how much each one did, so the
// report card can give the real reasons once a round is over.
export type Cause =
  | 'market' // the mood of the whole market, and interest rates
  | 'sector' // the mood about all companies in the same business
  | 'oil'
  | 'news' // news about the company between results
  | 'report' // what the results showed
  | 'outlook' // what the company said about the future on results day
  | 'early' // guesses about the next results
  | 'growth' // the profit that everyone expected
  | 'dividend'
  | 'mood' // the mood about this share alone

export interface Share extends RandomSource {
  symbol: string
  belief: number // rupees, without the next dividend
  mood: number // 0.1 means the price is about 10% above what investors believe it is worth
  hints: number // how much belief will shift before the next results, as news leaks out
  lean: number // how much belief will shift before the next results, as investors learn from the last ones
  prices: number[] // one for each day
  forecasts: number[] // the profit analysts expected for each quarter, in crores
  worth: number[] // the real worth at each results day. Keep this from the player.
  coming: { day: number; type: CompanyNews['type']; jump: number } | null // news later this quarter. Keep it from the player.
  news: { day: number; type: CompanyNews['type'] }[] // news so far, oldest first
  // What moved the price from the first day up to each day, added up. They are logarithms,
  // because those can be added. Keep this from the player until the round is over.
  causes: Record<Cause, number>[]
  waiting: { report: number; outlook: number } // from results that are out, but not in the price yet
  swing: number // how strongly the share followed the whole market on the last day
}

export interface ShareMarket extends RandomSource {
  mood: number // the whole market's mood
  sectorMoods: Record<Kind, number>
  push: number // news that is still sinking in
  nerves: number // 1 is a normal day, and 2 means prices swing twice as much
  newsDay: number // the day of this quarter when any surprise in the economy becomes news
  trend: number // where the index would be without any mood
  oil: number[] // the world oil price in dollars a barrel, one for each day
  oilView: number // what investors expect oil to cost in the years ahead
  oilRandom: RandomSource
  index: number[] // the whole market's level, one for each day
  shares: Share[]
  medicineRandom: RandomSource // moods and news of medicine companies. They have their own, so they never change the others.
  medicineNewsDay: number // the day of this quarter when any news about US medicine rules comes out
  medicineNews: { day: number; news: MedicineNews }[] // news so far, oldest first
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

// How much news about US rules moves every medicine share, in percent.
const medicineReaction: Record<MedicineNews, number> = { 'tax on medicines': -4, 'stricter inspections': -3, 'easier approvals': 3 }

const movesOil: Surprise[] = ['oil spike', 'oil slump', 'world slowdown']

const INDEX_START = 19000
const INSIGHT = 0.3 // how much investors know beyond the published accounts
const BIGGEST_DAY = 0.07 // the most that one piece of news moves the whole market in a day
const CATCH_UP = 0.85 // how far belief moves on results day. The rest takes longer to sink in.
const LEARNING = 0.7 // how much of one surprise investors expect to see again next time
const BIGGEST_LEAN = 0.05 // one shock doesn't teach them much, because it may just be bad luck
const BIGGEST_SURPRISE = 0.28 // even shocking results rarely move a big share more than this in one day
const OVERDO = 0.12 // a surprise also moves the mood, so prices often go a little too far
const ANALYST_SKILL = 0.3 // 0 would be a guess from the past, 1 would be knowing the answer
const BIGGEST_NEWS = 0.06 // the most that news about one company moves its share

// How each kind of share behaves. Real IT shares move together, and follow the rest of
// the market less than banks do. Their results also surprise people more.
interface Habits {
  sectorMood: number // how much moods swing in a day, for the whole sector and for each share
  ownMood: number
  moodDays: number // about how many days a mood about one share lasts
  usualGrowth: number // what analysts expect when they know nothing else
  heardEarly: number // how much of the next results investors work out before they are published
  talk: number // how much the boss's words on results day move the share, whatever the accounts say
}
const habits: Record<Kind, Habits> = {
  bank: { sectorMood: 0, ownMood: 0.0105, moodDays: 55, usualGrowth: 0.12, heardEarly: 0.55, talk: 0 },
  it: { sectorMood: 0.0074, ownMood: 0.007, moodDays: 55, usualGrowth: 0.08, heardEarly: 0.05, talk: 0.018 },
  group: { sectorMood: 0, ownMood: 0.0088, moodDays: 160, usualGrowth: 0.05, heardEarly: 0.4, talk: 0.012 },
  oil: { sectorMood: 0, ownMood: 0.0132, moodDays: 220, usualGrowth: 0.03, heardEarly: 0.4, talk: 0.01 },
  pharma: { sectorMood: 0.0074, ownMood: 0.0097, moodDays: 150, usualGrowth: 0.09, heardEarly: 0.1, talk: 0.02 },
}

// What investors think a share is worth, once results are out.
function investorsView(company: Company, interestRate: number): number {
  const published = publishedWorth(company, interestRate)
  const real = realWorth(company, interestRate)
  return published ** (1 - INSIGHT) * real ** INSIGHT
}

// Opens the market, on the day the first results are published.
export function openMarket(companies: Company[], { interestRate, oil, oilOutlook }: EconomyQuarter, seed: number): ShareMarket {
  const random: RandomSource = { randomState: seed }
  const mood = wobble(random, 0.03)
  const shares = companies.map((company, i): Share => {
    const belief = investorsView(company, interestRate)
    // Each share has its own random numbers, so adding a company never changes the others.
    const own: RandomSource = { randomState: seed ^ Math.imul(i + 1, 0x9e3779b1) }
    const ownMood = wobble(own, 0.04)
    return {
      symbol: company.symbol, belief, mood: ownMood, hints: 0, lean: 0, forecasts: [company.quarters[0].profit],
      prices: [belief * Math.exp(mood * marketSwing(company) + ownMood) + dividendInPrice(company, 0)], worth: [realWorth(company, interestRate)],
      coming: null, news: [], randomState: own.randomState,
      causes: [{ market: 0, sector: 0, oil: 0, news: 0, report: 0, outlook: 0, early: 0, growth: 0, dividend: 0, mood: 0 }],
      waiting: { report: 0, outlook: 0 }, swing: marketSwing(company),
    }
  })
  return {
    mood, sectorMoods: { bank: 0, it: 0, group: 0, oil: 0, pharma: 0 }, push: 0, nerves: 1, newsDay: 0, trend: INDEX_START,
    index: [INDEX_START * Math.exp(mood)], shares, surprises: [],
    oil: [oil], oilView: oilOutlook, oilRandom: { randomState: seed ^ 0x2c1b3c6d },
    medicineRandom: { randomState: seed ^ 0x19e377b5 }, medicineNewsDay: 0, medicineNews: [],
    randomState: random.randomState,
  }
}

// Starts a new quarter: analysts make their forecasts, and the date of any big news is
// set. "coming" is how each company will look when the quarter is over.
export function startQuarter(market: ShareMarket, coming: Company[], comingRate: number): ShareMarket {
  const random: RandomSource = { randomState: market.randomState }
  const newsDay = randomWhole(random, 4, DAYS_PER_QUARTER - 12)
  const medicineRandom: RandomSource = { ...market.medicineRandom }
  const medicineNewsDay = randomWhole(medicineRandom, 4, DAYS_PER_QUARTER - 8)
  const shares = market.shares.map((share, i): Share => {
    const own: RandomSource = { randomState: share.randomState }
    const company = coming[i]
    const forecast = forecastProfit(company, own)
    const view = investorsView(company, comingRate)

    // News about this company moves its share by what the news is worth, in one day.
    const news = newsInQuarter(company)
    const jump = news ? limit(Math.log(view / investorsView(news.without, comingRate)), BIGGEST_NEWS) : 0
    const firstDay = market.index.length // the first trading day of this quarter
    const day = firstDay + randomWhole(own, 3, DAYS_PER_QUARTER - 8)

    // Where belief would end up with no other news, against what the results will show.
    const before: Company = { ...company, quarters: company.quarters.slice(0, -1) } as Company
    const expected = share.belief * (1 + expectedGain(before, forecast))
    const gap = Math.log(view / expected) - jump - oilMoveIn(company)
    return {
      ...share, hints: limit(gap, BIGGEST_SURPRISE) * habits[company.kind].heardEarly, forecasts: [...share.forecasts, forecast],
      coming: news && { day, type: news.type, jump }, randomState: own.randomState,
    }
  })
  return { ...market, newsDay, shares, medicineRandom, medicineNewsDay, randomState: random.randomState }
}

// What the newest quarter's oil price did to the share. Prices already show this by results day.
function oilMoveIn(company: Company): number {
  if (company.kind !== 'oil' && company.kind !== 'group') return 0
  const [before, now] = company.work.slice(-2)
  return oilSwing(company) * Math.log(now.oilOutlook / before.oilOutlook)
}

// Analysts start from the same quarter last year and assume recent growth will continue.
// They also hear a little about how the quarter is really going, but never about bad luck.
// Nobody knows yet what oil will do, so they use last quarter's prices.
function forecastProfit(coming: Company, random: RandomSource): number {
  const { usualGrowth } = habits[coming.kind]
  const index = coming.quarters.length - 1
  const profitOf = (quarter: number) => ordinaryProfit(coming, quarter, index - 1)
  const actual = profitOf(index)
  let guess = profitOf(index - 1)
  if (index >= 4) {
    const recent = index >= 5 ? profitOf(index - 1) / profitOf(index - 5) - 1 : usualGrowth
    const growth = Math.min(0.35, Math.max(-0.2, recent * 0.6 + usualGrowth * 0.4))
    guess = profitOf(index - 4) * (1 + growth)
  }
  const forecast = guess * (1 - ANALYST_SKILL) + actual * ANALYST_SKILL
  return Math.round((forecast * (1 + wobble(random, 0.012))) / 10) * 10
}

// One trading day. "before" and "coming" are the economy last quarter and this quarter.
export function addDay(
  market: ShareMarket, day: number, companies: Company[], before: EconomyQuarter, coming: EconomyQuarter,
): ShareMarket {
  const random: RandomSource = { randomState: market.randomState }

  // Most of any big news hits prices on the day it arrives, so nobody can sell first. The
  // rest sinks in over a couple of weeks. Sometimes the first reaction was too strong,
  // and then prices come part of the way back.
  let sinking = market.push * 0.16
  let push = market.push - sinking
  let { surprises } = market
  if (day === market.newsDay && coming.surprise) {
    surprises = [...surprises, { day: market.index.length, surprise: coming.surprise }]
    const total = (marketReaction[coming.surprise] / 100) * randomBetween(random, 0.6, 1.4)
    const atOnce = limit(total * randomBetween(random, 0.6, 1.2), BIGGEST_DAY)
    sinking += atOnce
    push += total - atOnce
  }

  // Moods wander, and slowly drift back to calm.
  const shock = busyDay(random, 0.0066)
  const mood = market.mood * (1 - 1 / 130) + sinking + shock * market.nerves
  // Big news and wild days make everyone nervous, and quiet days slowly calm them down.
  // Only the shock itself counts here, or fear would feed on itself and never end.
  const alarm = Math.max(0, Math.abs(shock) - 0.015) * 40 + Math.abs(sinking) * 14
  const nerves = Math.min(3, 1 + (market.nerves - 1) * 0.97 + alarm)

  // Oil. Its price and what investors expect from it both end the quarter where the economy
  // says. Expectations jump as soon as there is news. The price itself takes a few weeks.
  const oilRandom: RandomSource = { ...market.oilRandom }
  const daysLeft = DAYS_PER_QUARTER - day
  const isOilNews = coming.surprise !== null && movesOil.includes(coming.surprise)
  const unexpected = isOilNews && day < market.newsDay // nobody sees it coming
  const today = market.index.length
  const oilWobble = wobble(oilRandom, 0.012) * Math.sqrt(1 - 1 / daysLeft)
  const priceGap = Math.log(coming.oil / market.oil.at(-1)!)
  const viewGap = Math.log(coming.oilOutlook / market.oilView)
  const jump = isOilNews && day === market.newsDay ? randomBetween(oilRandom, 0.8, 1.15) : 1 / daysLeft
  const viewStep = (unexpected ? 0 : viewGap * jump) + oilWobble
  const priceStep = (unexpected ? 0 : priceGap * Math.max(Math.min(jump, 0.45), 1 / daysLeft, isOilNews ? 0.12 : 0)) + oilWobble
  const oilView = market.oilView * Math.exp(viewStep)
  const oil = [...market.oil, market.oil.at(-1)! * Math.exp(priceStep)]

  // Moods inside one business, such as IT.
  const sectorMoods = { ...market.sectorMoods }
  const medicineRandom: RandomSource = { ...market.medicineRandom }
  for (const kind of Object.keys(habits) as Kind[]) {
    if (habits[kind].sectorMood === 0) continue
    const source = kind === 'pharma' ? medicineRandom : random
    sectorMoods[kind] = sectorMoods[kind] * (1 - 1 / 90) + busyDay(source, habits[kind].sectorMood) * (0.6 + 0.4 * nerves)
  }
  // New US rules move every medicine share on the day they are announced. The mood fades
  // later, while the rules slowly show up in the accounts.
  let { medicineNews } = market
  if (day === market.medicineNewsDay && coming.medicineNews) {
    medicineNews = [...medicineNews, { day: today, news: coming.medicineNews }]
    sectorMoods.pharma += (medicineReaction[coming.medicineNews] / 100) * randomBetween(medicineRandom, 0.7, 1.3)
  }

  // The market grows with the economy, and is worth less when interest rates rise.
  const yearlyGrowth = (coming.growth + coming.inflation) / 100
  const rateEffect = ((coming.interestRate - before.interestRate) * -0.035) / DAYS_PER_QUARTER
  const trend = market.trend * (1 + yearlyGrowth / DAYS_PER_YEAR + rateEffect)

  const shares = market.shares.map((share, i): Share => {
    const own: RandomSource = { randomState: share.randomState }
    const company = companies[i]
    // If all goes as expected, the company is worth a little more every day.
    const growth = expectedGain(company, share.forecasts.at(-1)!) / DAYS_PER_QUARTER
    const early = (share.lean + share.hints) / DAYS_PER_QUARTER
    let belief = share.belief * (1 + growth + rateEffect + early)
    belief *= Math.exp(viewStep * oilSwing(company))
    let { news } = share
    if (share.coming?.day === today) {
      belief *= Math.exp(share.coming.jump)
      news = [...news, { day: today, type: share.coming.type }]
    }
    const ownMood = share.mood * (1 - 1 / habits[company.kind].moodDays) + busyDay(own, habits[company.kind].ownMood) * (0.6 + 0.4 * nerves)
    const swing = marketSwing(company)
    const exDividend = belief * Math.exp(mood * swing + sectorMoods[company.kind] + ownMood)
    const price = exDividend + dividendInPrice(company, today)

    // Write down what moved the price today.
    const moved = {
      market: mood * swing - market.mood * share.swing + rateEffect,
      sector: sectorMoods[company.kind] - market.sectorMoods[company.kind],
      oil: viewStep * oilSwing(company),
      news: share.coming?.day === today ? share.coming.jump : 0,
      ...share.waiting,
      early,
      growth: Math.log(1 + growth + rateEffect + early) - rateEffect - early,
      mood: ownMood - share.mood,
    }
    // Whatever is left is the dividend, which is the only other thing in the price.
    const dividend = Math.log(price / share.prices.at(-1)!) - Object.values(moved).reduce((total, part) => total + part, 0)
    const causes = [...share.causes, addCauses(share.causes.at(-1)!, { ...moved, dividend })]
    return {
      ...share, belief, mood: ownMood, news, causes, waiting: { report: 0, outlook: 0 }, swing,
      prices: [...share.prices, price], randomState: own.randomState,
    }
  })
  const index = [...market.index, trend * Math.exp(mood)]
  return {
    ...market, push, nerves, mood, sectorMoods, trend, index, shares, surprises, oil, oilView, oilRandom, medicineRandom, medicineNews,
    randomState: random.randomState,
  }
}

// Results day. Investors compare what they believed with what the accounts now say.
export function publishResults(market: ShareMarket, companies: Company[], interestRate: number): ShareMarket {
  const shares = market.shares.map((share, i): Share => {
    const gap = Math.log(investorsView(companies[i], interestRate) / share.belief)
    const surprise = limit(gap, BIGGEST_SURPRISE)
    const own: RandomSource = { randomState: share.randomState }
    const talk = busyDay(own, habits[companies[i].kind].talk)
    // By now analysts have seen what oil did during the quarter, and changed their forecasts.
    const index = companies[i].quarters.length - 1
    const fromPrices = ordinaryProfit(companies[i], index) - ordinaryProfit(companies[i], index, index - 1)
    const forecast = Math.round((share.forecasts.at(-1)! + fromPrices) / 10) * 10
    return {
      ...share,
      forecasts: [...share.forecasts.slice(0, -1), forecast],
      belief: share.belief * Math.exp(surprise * CATCH_UP),
      mood: share.mood + surprise * OVERDO + talk,
      waiting: { report: surprise * (CATCH_UP + OVERDO), outlook: talk },
      lean: limit((share.lean + surprise) * LEARNING, BIGGEST_LEAN),
      worth: [...share.worth, realWorth(companies[i], interestRate)],
      randomState: own.randomState,
    }
  })
  return { ...market, shares }
}

function addCauses(before: Record<Cause, number>, today: Record<Cause, number>): Record<Cause, number> {
  const total = { ...before }
  for (const cause of Object.keys(today) as Cause[]) total[cause] += today[cause]
  return total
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
