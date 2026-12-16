// The economy that every company in the game lives through. It moves one quarter
// at a time, and each quarter follows from the one before it. For example, dearer
// oil raises prices, higher prices push up interest rates, and higher interest
// rates slow growth a few months later.
//
// It is made up, but kept in a range that would look normal for India. It leaves out
// once-in-a-lifetime events like the 2020 lockdown, when the economy shrank sharply.

import { nextRandom, randomBetween, wobble, type RandomSource } from './random.ts'

// Surprises that can hit the economy. Each one arrives suddenly and then fades.
export type Surprise =
  | 'oil spike'
  | 'oil slump'
  | 'world slowdown'
  | 'spending boom'
  | 'poor monsoon'
  | 'good monsoon'

// News about selling Indian medicines in the US. It matters to medicine companies, and to
// hardly anyone else.
export type MedicineNews = 'tax on medicines' | 'stricter inspections' | 'easier approvals'

export interface EconomyQuarter {
  growth: number // how much bigger the economy is than a year ago, in percent
  inflation: number // how much prices have risen in a year, in percent
  interestRate: number // the Reserve Bank's main rate (the repo rate), in percent
  oil: number // dollars per barrel
  oilOutlook: number // what investors expect oil to cost in the years ahead
  rupee: number // rupees needed to buy one dollar, so a higher number is a weaker rupee
  worldGrowth: number // how fast rich countries are growing, in percent. Indian IT companies' clients are there.
  surprise: Surprise | null // what hit the economy this quarter, if anything
  medicinePrices: number // how fast US prices of copied medicines are changing, next to a usual year, in percent
  medicineNews: MedicineNews | null
}

export interface Economy extends RandomSource {
  quarters: EconomyQuarter[] // oldest first
  current: { name: Surprise; strength: number } | null // the surprise still being felt
}

// What "normal" looks like. The economy drifts back towards these over time.
const NORMAL_GROWTH = 7
const NORMAL_OIL = 78
const INFLATION_TARGET = 4
const NORMAL_RATE = 5.75
export const NORMAL_WORLD_GROWTH = 2
const RUPEE_DRIFT = 0.65 // the rupee weakens by this percent in a normal quarter

const SURPRISE_CHANCE = 0.16 // per quarter, if nothing else is going on
const FADE = 0.5 // how much of a surprise is left one quarter later

// How hard each surprise pushes in its first quarter, at full strength. Oil and the
// rupee are in percent. Growth and inflation are in percentage points. Anything not
// listed still changes, but only as a knock-on effect. Oil spikes have no push on
// inflation here, for example, because dearer oil raises it anyway.
const surprises: Record<Surprise, { oil?: number; growth?: number; inflation?: number; rupee?: number; world?: number }> = {
  'oil spike': { oil: 36, rupee: 1, world: -0.4 },
  'oil slump': { oil: -26, world: 0.3 },
  'world slowdown': { oil: -15, growth: -1.7, rupee: 2.2, world: -1.9 },
  'spending boom': { growth: 1.1, inflation: 0.5 },
  'poor monsoon': { growth: -0.5, inflation: 1.6 },
  'good monsoon': { growth: 0.3, inflation: -1.3 },
}
const surpriseNames = Object.keys(surprises) as Surprise[]

// How much each kind of medicine news changes US prices, in percent a year.
const MEDICINE_NEWS_CHANCE = 0.16
const medicineNews: Record<MedicineNews, number> = { 'tax on medicines': -8, 'stricter inspections': -5, 'easier approvals': 6 }
const medicineNewsNames = Object.keys(medicineNews) as MedicineNews[]

// Makes an economy with some history behind it.
export function createEconomy(seed: number, quartersOfHistory: number): Economy {
  const random: RandomSource = { randomState: seed }
  const first: EconomyQuarter = {
    growth: randomBetween(random, 6, 8),
    inflation: randomBetween(random, 3.5, 5.5),
    interestRate: Math.round(randomBetween(random, 5, 6.5) * 4) / 4,
    oil: randomBetween(random, 65, 90),
    oilOutlook: NORMAL_OIL,
    rupee: randomBetween(random, 77, 83),
    worldGrowth: randomBetween(random, 1.5, 2.5),
    surprise: null,
    medicinePrices: 0,
    medicineNews: null,
  }
  let economy: Economy = { quarters: [first], current: null, randomState: random.randomState }

  // Run two extra years first and drop them, so the history doesn't always start out calm.
  for (let i = 0; i < 7 + quartersOfHistory; i++) economy = addQuarter(economy)
  return { ...economy, quarters: economy.quarters.slice(-quartersOfHistory) }
}

// Returns a copy of the economy with one more quarter. It never changes the original,
// so many different futures can be tried from the same moment.
// Pass a surprise to make it happen now, for example when a story needs an oil spike.
export function addQuarter(economy: Economy, forced?: Surprise): Economy {
  const random: RandomSource = { randomState: economy.randomState }
  const last = economy.quarters.at(-1)!
  const twoAgo = economy.quarters.at(-2) ?? last

  // 1. Does something new hit the economy, or is an old surprise still fading?
  let current = economy.current
  const chance = nextRandom(random)
  const pick = surpriseNames[Math.floor(nextRandom(random) * surpriseNames.length)]
  const size = randomBetween(random, 0.6, 1.3)
  // Oil that is already very dear doesn't spike again, and very cheap oil doesn't slump.
  const tooMuch = (pick === 'oil spike' && last.oil > 95) || (pick === 'oil slump' && last.oil < 60)
  const isNew =
    forced !== undefined || (current === null && chance < SURPRISE_CHANCE && !tooMuch)
  if (isNew) current = { name: forced ?? pick, strength: size }
  const push = (part: 'oil' | 'growth' | 'inflation' | 'rupee' | 'world') =>
    current ? (surprises[current.name][part] ?? 0) * current.strength : 0

  // 2. Oil: drifts back to normal, plus everyday ups and downs.
  const wobbleInOil = wobble(random, 6)
  const oilChange = ((NORMAL_OIL - last.oil) / NORMAL_OIL) * 20 + push('oil') + wobbleInOil
  const oil = last.oil * (1 + oilChange / 100)

  // Everyone knows that oil drifts back to normal, and that an old surprise fades slowly. So
  // only something new changes what investors expect. A new surprise counts for a bit more
  // than its first push, because part of it is still to come.
  const news = wobbleInOil + (isNew ? push('oil') * 1.2 : 0)
  const outlook = Math.log(last.oilOutlook / NORMAL_OIL) * 0.97 + Math.log(1 + news / 100)
  const oilOutlook = NORMAL_OIL * Math.exp(outlook)

  // 3. Growth: high interest rates slow it, but only after about half a year.
  //    What matters is the rate after taking off inflation.
  const realRate = twoAgo.interestRate - twoAgo.inflation
  const growth =
    last.growth +
    (NORMAL_GROWTH - last.growth) * 0.35 -
    (realRate - (NORMAL_RATE - INFLATION_TARGET)) * 0.15 -
    oilChange * 0.01 +
    push('growth') +
    wobble(random, 0.4)

  // 4. The rupee: India buys most of its oil in dollars, so dearer oil weakens it.
  const rupeeChange =
    RUPEE_DRIFT + oilChange * 0.035 + push('rupee') + wobble(random, 0.9)
  const rupee = last.rupee * (1 + rupeeChange / 100)

  // 5. Inflation: rises with dearer oil, a weaker rupee and a fast-growing economy.
  const inflation =
    last.inflation +
    (INFLATION_TARGET - last.inflation) * 0.3 +
    (last.growth - NORMAL_GROWTH) * 0.12 +
    oilChange * 0.02 +
    (rupeeChange - RUPEE_DRIFT) * 0.08 +
    push('inflation') +
    wobble(random, 0.45)

  // 6. The Reserve Bank reacts to what it can already see.
  const interestRate = setInterestRate(last.interestRate, inflation, growth)

  // 7. Rich countries: their economies drift back to normal too.
  const worldGrowth =
    last.worldGrowth + (NORMAL_WORLD_GROWTH - last.worldGrowth) * 0.3 + push('world') + wobble(random, 0.3)

  // 8. Medicines in the US. They have random numbers of their own, because the rest of the
  //    economy doesn't notice them. After big news, things stay quiet for a while.
  const medicine: RandomSource = { randomState: economy.randomState ^ 0x5f3a91c7 }
  const isQuiet = economy.quarters.slice(-3).every((quarter) => quarter.medicineNews === null)
  const isMedicineNews = nextRandom(medicine) < MEDICINE_NEWS_CHANCE && isQuiet
  const newsType = medicineNewsNames[Math.floor(nextRandom(medicine) * medicineNewsNames.length)]
  const medicinePrices = last.medicinePrices * 0.72 + wobble(medicine, 0.9) + (isMedicineNews ? medicineNews[newsType] * randomBetween(medicine, 0.7, 1.3) : 0)

  // 9. The surprise fades, and is forgotten once it is too weak to matter.
  const strength = current ? current.strength * FADE : 0
  return {
    quarters: [
      ...economy.quarters,
      {
        growth, inflation, interestRate, oil, oilOutlook, rupee, worldGrowth, surprise: isNew ? current!.name : null,
        medicinePrices, medicineNews: isMedicineNews ? newsType : null,
      },
    ],
    current: current && strength > 0.1 ? { name: current.name, strength } : null,
    randomState: random.randomState,
  }
}

// The Reserve Bank raises its rate to fight inflation, and cuts it when growth is weak.
// It moves in steps of a quarter of a percent, by half a percent at most each quarter,
// and leaves the rate alone if it is already about right.
function setInterestRate(now: number, inflation: number, growth: number): number {
  const wanted =
    NORMAL_RATE + (inflation - INFLATION_TARGET) * 0.8 + (growth - NORMAL_GROWTH) * 0.35
  const gap = wanted - now
  if (Math.abs(gap) < 0.4) return now
  const step = Math.abs(gap) > 1.1 ? 0.5 : 0.25
  return Math.min(9, Math.max(3.5, now + Math.sign(gap) * step))
}
