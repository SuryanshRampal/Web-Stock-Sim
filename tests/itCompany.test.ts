// Checks the IT companies: that their accounts add up, that their stories have the right
// effects, and that reading carefully helps without ever guaranteeing anything.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { itProfiles } from '../src/data/itCompanies.ts'
import { newsInQuarter } from '../src/engine/company.ts'
import { addQuarter, createEconomy } from '../src/engine/economy.ts'
import { getItYears, itRatios, type ItYear } from '../src/engine/itAccounts.ts'
import { addItQuarter, createItCompanies, createItCompany, type ItCompany, type ItStory } from '../src/engine/itCompany.ts'
import { publishedItWorth, realItWorth } from '../src/engine/itValue.ts'
import { DAYS_PER_QUARTER } from '../src/engine/calendar.ts'
import { createWorld, HISTORY, nextDay } from '../src/engine/world.ts'
import { annualFile, resultsFile } from '../src/files/companyFiles.ts'
import { findProblems } from '../tools/checkAccounts.ts'

// A game's IT companies at the start, and again some quarters later.
function play(seed: number, quarters: number) {
  let economy = createEconomy(seed, HISTORY)
  const start = createItCompanies(economy, seed)
  let companies = start
  for (let i = 0; i < quarters; i++) {
    economy = addQuarter(economy)
    companies = companies.map((company) => addItQuarter(company, economy))
  }
  return { economy, start, companies }
}

const average = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length
const share = (values: boolean[]) => average(values.map(Number)) // the part that is true, from 0 to 1
const isIt = (company: { kind: string }): company is ItCompany => company.kind === 'it'

test('the same seed gives the same IT companies, and another seed gives different ones', () => {
  assert.deepEqual(play(4, 4).companies, play(4, 4).companies)
  assert.notDeepEqual(play(4, 4).companies, play(5, 4).companies)
})

test('every account adds up, across 500 games that go on for five more years', () => {
  for (let seed = 0; seed < 500; seed++) {
    for (const company of play(seed, 20).companies) {
      assert.deepEqual(findProblems(company), [], `seed ${seed}`)
      for (const { promoters, foreign, indianFunds, public: others } of company.owners) {
        assert.ok(Math.abs(promoters + foreign + indianFunds + others - 100) < 1e-9, `seed ${seed}`)
        assert.ok(foreign > 0 && indianFunds > 0 && others > 0, `seed ${seed}`)
      }
    }
  }
})

test('the check for mistakes really does find one', () => {
  const broken = structuredClone(play(1, 0).companies[0])
  broken.quarters[5].orderBook += 1
  assert.ok(findProblems(broken).length > 0)
})

test('adding a quarter leaves the original company alone', () => {
  const { economy, start } = play(2, 1)
  const before = structuredClone(start[0])
  addItQuarter(start[0], economy)
  assert.deepEqual(start[0], before)
})

// What one story looks like in the accounts of the third year, on average.
function usual(story: ItStory) {
  const seen = Array.from({ length: 300 }, (_, seed) => {
    const company = createItCompany(itProfiles[seed % 2], createEconomy(seed, HISTORY), seed, story)
    const [first, last, now] = getItYears(company)
    const ratios = [first, now].map((year) => itRatios(year, year.before, company.shares, 1))
    return {
      dealsWon: ratios[1].dealsWon, biggestClient: ratios[1].biggestClient,
      moreLeaving: ratios[1].leaving - ratios[0].leaving, moreUnbilled: ratios[1].unbilledDays - ratios[0].unbilledDays,
      profitGrowth: now.profit / first.profit - 1, revenueGrowth: now.dollarRevenue / last.dollarRevenue - 1,
    }
  })
  return Object.fromEntries(Object.keys(seen[0]).map((key) =>
    [key, average(seen.map((item) => item[key as keyof typeof item]))])) as (typeof seen)[number]
}

test('each story leaves clues, and trouble shows in the deals before it shows in the profit', () => {
  const steady = usual('steady')
  const losing = usual('quietly losing work')
  const leaning = usual('leaning on one client')
  const turning = usual('turning around')
  assert.ok(losing.dealsWon < 1 && steady.dealsWon > 1.04)
  assert.ok(losing.moreLeaving > steady.moreLeaving + 1.5)
  assert.ok(losing.moreUnbilled > steady.moreUnbilled + 2)
  assert.ok(losing.profitGrowth > 0, 'profit still looks fine after two years')
  assert.ok(leaning.biggestClient > steady.biggestClient + 5)
  assert.ok(leaning.revenueGrowth > steady.revenueGrowth)
  assert.ok(turning.moreLeaving < -2)
})

test('a slow world economy means fewer new deals', () => {
  const growth: number[] = []
  for (let seed = 0; seed < 200; seed++) {
    const economy = createEconomy(seed, HISTORY)
    const [company] = createItCompanies(economy, seed)
    const dealsAfter = (slow: boolean) => {
      const next = addQuarter(economy)
      const quarters = [...next.quarters]
      quarters[HISTORY] = { ...quarters[HISTORY], worldGrowth: slow ? -0.5 : 2.5 }
      return addItQuarter(company, { ...next, quarters }).quarters.at(-1)!.newDeals
    }
    growth.push(dealsAfter(true) / dealsAfter(false) - 1)
  }
  assert.ok(average(growth) < -0.02, `${average(growth)}`)
})

test('hiding unpaid work lowers the real worth, but not what investors can see', () => {
  const [company] = play(12, 0).companies
  const hiding: ItCompany = { ...company, unadmitted: company.unadmitted.map((amount, i) => amount + i * 60) }
  assert.ok(realItWorth(hiding, 6) < realItWorth(company, 6) * 0.95)
  assert.equal(publishedItWorth(hiding, 6), publishedItWorth(company, 6))
})

test('news about a company moves its share at once, the right way, and never by much', () => {
  const moves: Record<string, number[]> = { 'big deal': [], 'client cut': [] }
  for (let seed = 0; seed < 250; seed++) {
    let world = createWorld(seed)
    for (let i = 0; i < 2 * DAYS_PER_QUARTER; i++) world = nextDay(world)
    const { shares, index } = world.market
    shares.forEach(({ prices, news }, i) => {
      for (const { day, type } of news) {
        if (world.now.companies[i].kind !== 'it') continue
        assert.ok(day < prices.length, 'never from the future')
        moves[type].push(prices[day] / prices[day - 1] - index[day] / index[day - 1])
      }
    })
  }
  assert.ok(moves['big deal'].length > 200 && moves['client cut'].length > 50)
  assert.ok(average(moves['big deal']) > 0.005 && average(moves['big deal']) < 0.04, `${average(moves['big deal'])}`)
  assert.ok(average(moves['client cut']) < -0.02 && average(moves['client cut']) > -0.065, `${average(moves['client cut'])}`)
})

test('a quarter without news has none, and a big deal is worth something', () => {
  for (let seed = 0; seed < 100; seed++) {
    for (const company of play(seed, 1).companies) {
      const news = newsInQuarter(company)
      const { cancelled } = company.quarters.at(-1)!
      assert.equal(news === null, cancelled === 0 && company.bigDeals.at(-1) === 0)
      if (news?.type === 'big deal' && isIt(news.without)) assert.ok(realItWorth(company, 6) > realItWorth(news.without, 6))
      if (news?.type === 'client cut' && isIt(news.without)) assert.ok(realItWorth(company, 6) < realItWorth(news.without, 6))
    }
  }
})

test('reading the deals beats chasing growth, and nothing is certain', () => {
  const reading: boolean[] = []
  const chasing: boolean[] = []
  const START = (HISTORY - 1) * DAYS_PER_QUARTER
  for (let seed = 0; seed < 900; seed++) {
    let world = createWorld(seed)
    const years = world.now.companies.filter(isIt).map(getItYears)
    for (let i = 0; i < 2 * DAYS_PER_QUARTER; i++) world = nextDay(world)
    const returns = world.market.shares.slice(2, 4).map(({ prices }) => prices.at(-1)! / prices[START])
    const wasRight = (score: (years: ItYear[]) => number) =>
      (score(years[0]) > score(years[1])) === (returns[0] > returns[1])
    reading.push(wasRight(([, , now]) => (now.newDeals - now.cancelled) / now.dollarRevenue))
    chasing.push(wasRight(([, last, now]) => now.revenue / last.revenue))
  }
  assert.ok(share(reading) > 0.56 && share(reading) < 0.72, `reading: ${share(reading)}`)
  assert.ok(share(chasing) > 0.4 && share(chasing) < 0.56, `chasing: ${share(chasing)}`)
})

test('IT shares behave like real ones on results days', () => {
  const moves: number[] = []
  for (let seed = 1; seed <= 250; seed++) {
    for (const { prices } of createWorld(seed).market.shares.slice(2, 4)) {
      for (let day = DAYS_PER_QUARTER + 1; day < prices.length; day += DAYS_PER_QUARTER) {
        moves.push(Math.abs(prices[day] / prices[day - 1] - 1) * 100)
      }
    }
  }
  moves.sort((a, b) => a - b)
  // For TCS and Infosys, the middle move was 2.1%, and about one in twenty passed 7.9%.
  const middle = moves[Math.floor(moves.length / 2)]
  const wild = moves[Math.floor(moves.length * 0.95)]
  assert.ok(middle > 1.4 && middle < 2.8, `middle ${middle}`)
  assert.ok(wild > 4.5 && wild < 9.5, `wild ${wild}`)
})

test('the files never show a missing number or give the story away', () => {
  for (let seed = 0; seed < 200; seed++) {
    const { economy, companies } = play(seed, 4)
    for (const company of companies) {
      const files = [annualFile(company, economy, 2), annualFile(company, economy, 3), resultsFile(company, economy, 12 + (seed % 4))]
      const pages = files.flatMap((file) => file.pages).join('')
      assert.doesNotMatch(pages, /undefined|NaN|Infinity|\[object/, `seed ${seed}`)
      for (const { story } of company.stories) {
        // "steady" is left out because it is an ordinary word that a letter may use.
        if (story !== 'steady') assert.ok(!pages.includes(story), `seed ${seed}: ${story}`)
      }
    }
  }
})
