// Everything in one game, moving together one trading day at a time: the economy, the
// companies and the share market.
//
// "now" is what has been published. "coming" is how the current quarter will turn out.
// It is already decided, but nobody in the game knows it until results day.

import { DAYS_PER_QUARTER } from './calendar.ts'
import { addCompanyQuarter, createCompanies, createOthers, type Company } from './company.ts'
import { addQuarter, createEconomy, type Economy } from './economy.ts'
import { addDay, openMarket, publishResults, startQuarter, type ShareMarket } from './shareMarket.ts'

export const HISTORY = 12 // quarters played before the game starts

interface Snapshot {
  economy: Economy
  companies: Company[] // the ones with accounts, in the same order as market.shares
  others: Company[] // only for the averages on the company pages. See shareRatios.ts.
}

export interface World {
  now: Snapshot
  coming: Snapshot // keep this from the player
  market: ShareMarket
  day: number // trading days finished in the current quarter
}

// Makes a game with three years of history, ready for the first trading day.
export function createWorld(seed: number): World {
  // The same economy and companies as "npm run files" makes for this game number.
  const economy = createEconomy(seed, HISTORY)
  const past = (quarters: number): Economy => ({ ...economy, quarters: economy.quarters.slice(0, quarters) })
  let companies = createCompanies(past(1), seed)
  let market = openMarket(companies, economy.quarters[0], seed ^ 0x5bd1e995)

  // Live through the past day by day, so that the price charts have a history.
  for (let quarter = 1; quarter < HISTORY; quarter++) {
    const coming = {
      economy: past(quarter + 1), companies: companies.map((company) => addCompanyQuarter(company, economy)), others: [],
    }
    const rate = coming.economy.quarters.at(-1)!.interestRate
    let world: World = {
      now: { economy: past(quarter), companies, others: [] }, coming, market: startQuarter(market, coming.companies, rate), day: 0,
    }
    for (let day = 0; day < DAYS_PER_QUARTER; day++) world = tradeOneDay(world)
    market = publishResults(world.market, coming.companies, rate)
    companies = coming.companies
  }
  return beginQuarter({ economy, companies, others: createOthers(economy, seed ^ 0x2f6b41c7) }, market)
}

function beginQuarter(now: Snapshot, market: ShareMarket): World {
  const economy = addQuarter(now.economy)
  const addTo = (companies: Company[]) => companies.map((company) => addCompanyQuarter(company, economy))
  const coming = { economy, companies: addTo(now.companies), others: addTo(now.others) }
  return { now, coming, market: startQuarter(market, coming.companies, economy.quarters.at(-1)!.interestRate), day: 0 }
}

function tradeOneDay(world: World): World {
  const { now, coming, market, day } = world
  const before = now.economy.quarters.at(-1)!
  const during = coming.economy.quarters.at(-1)!
  return { ...world, market: addDay(market, day, now.companies, before, during), day: day + 1 }
}

// Is the quarter over, with results waiting to be published?
export function isResultsDay(world: World): boolean {
  return world.day >= DAYS_PER_QUARTER
}

// Returns a copy of the world one trading day later. When the quarter is over, the
// results come out first, and the next day's prices react to them.
export function nextDay(world: World): World {
  return tradeOneDay(isResultsDay(world) ? openResults(world) : world)
}

// Publishes the results and starts the next quarter, without trading yet.
export function openResults(world: World): World {
  if (!isResultsDay(world)) throw new Error('The quarter is not over yet.')
  const { coming, market } = world
  const rate = coming.economy.quarters.at(-1)!.interestRate
  return beginQuarter(coming, publishResults(market, coming.companies, rate))
}
