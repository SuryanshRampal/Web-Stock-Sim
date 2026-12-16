// Checks Relianz and Oil & Natural Gas Syndicate: that their accounts add up, that their
// stories leave clues, and that oil moves their shares without giving anybody an easy win.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { groupProfiles, oilProfiles } from '../src/data/energyCompanies.ts'
import { addCompanyQuarter, createCompanies, newsInQuarter, publishedWorth, realWorth, type Company } from '../src/engine/company.ts'
import { addQuarter, createEconomy } from '../src/engine/economy.ts'
import { createGroup, getGroupWorkYears, type GroupCompany, type GroupStory } from '../src/engine/groupCompany.ts'
import { getIndustryYears, industryRatios } from '../src/engine/industryAccounts.ts'
import { createOilCompany, getOilWorkYears, type OilCompany, type OilStory } from '../src/engine/oilCompany.ts'
import { DAYS_PER_QUARTER } from '../src/engine/calendar.ts'
import { createWorld, HISTORY, nextDay } from '../src/engine/world.ts'
import { annualFile, resultsFile } from '../src/files/companyFiles.ts'
import { findProblems } from '../tools/checkAccounts.ts'

const isEnergy = (company: Company): company is GroupCompany | OilCompany => company.kind === 'group' || company.kind === 'oil'

// A game's two energy companies at the start, and again some quarters later.
function play(seed: number, quarters: number) {
  let economy = createEconomy(seed, HISTORY)
  const start = createCompanies(economy, seed).filter(isEnergy)
  let companies: Company[] = start
  for (let i = 0; i < quarters; i++) {
    economy = addQuarter(economy)
    companies = companies.map((company) => addCompanyQuarter(company, economy))
  }
  return { economy, start, companies: companies.filter(isEnergy) }
}

const average = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length
const averages = <T extends Record<string, number>>(seen: T[]) =>
  Object.fromEntries(Object.keys(seen[0]).map((key) => [key, average(seen.map((item) => item[key]))])) as T

test('the same seed gives the same energy companies, and another seed gives different ones', () => {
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
      if (company.kind === 'group') continue
      // Every barrel is either still in the ground, or was pumped.
      company.work.forEach(({ reserves, found, pumped }, i) => {
        assert.equal(reserves, (company.work[i - 1]?.reserves ?? company.openingReserves) + found - pumped, `seed ${seed}`)
      })
    }
  }
})

test('the check for mistakes really does find one', () => {
  const broken = structuredClone(play(1, 0).companies[0])
  broken.quarters[5].sheet.projects += 1
  assert.ok(findProblems(broken).length > 0)
})

test('adding a quarter leaves the original company alone', () => {
  const { economy, start } = play(2, 1)
  const before = structuredClone(start)
  start.forEach((company) => addCompanyQuarter(company, economy))
  assert.deepEqual(start, before)
})

// What one story looks like in the accounts of the third year, on average.
const usualOil = (story: OilStory) => averages(Array.from({ length: 250 }, (_, seed) => {
  const company = createOilCompany(oilProfiles[0], createEconomy(seed, HISTORY), seed, story)
  const [first, last, now] = getOilWorkYears(company)
  const [, , year] = getIndustryYears(company)
  return {
    replaced: (now.found / now.pumped) * 100, moreWaiting: now.waiting / first.waiting - 1,
    goodWells: now.goodWells / now.wells, output: now.pumped / last.pumped - 1, margin: year.operatingProfit / year.revenue,
  }
}))

const usualGroup = (story: GroupStory) => averages(Array.from({ length: 250 }, (_, seed) => {
  const company = createGroup(groupProfiles[0], createEconomy(seed, HISTORY), seed, story)
  const [first, , now] = getIndustryYears(company)
  const [firstWork, , work] = getGroupWorkYears(company)
  const [before, after] = [first, now].map((year) => industryRatios(year, year.before, company.shares, 1))
  return {
    shopSales: now.income.Shops / work.shops / (first.income.Shops / firstWork.shops) - 1, moreShops: work.shops / firstWork.shops - 1,
    moreStock: after.stockDays - before.stockDays, moreDebt: now.sheet.debt / first.sheet.debt - 1,
    moreProjects: now.sheet.projects / first.sheet.projects - 1, phones: work.phoneProfit / firstWork.phoneProfit - 1,
  }
}))

test('each oil story leaves clues, and a company running dry still looks profitable', () => {
  const steady = usualOil('steady')
  const dry = usualOil('fields running dry')
  const newField = usualOil('building a new field')
  assert.ok(dry.replaced < 60 && steady.replaced > 85, `${dry.replaced} and ${steady.replaced}`)
  assert.ok(dry.moreWaiting > steady.moreWaiting + 0.5)
  assert.ok(dry.goodWells < steady.goodWells - 0.08)
  assert.ok(dry.margin > 0.3, 'the trouble is in the ground, not in the profit yet')
  assert.ok(newField.replaced > steady.replaced + 10 && newField.output > steady.output)
})

test('each group story leaves clues', () => {
  const steady = usualGroup('steady')
  const shops = usualGroup('too many shops')
  const building = usualGroup('borrowing to build')
  const phones = usualGroup('phones taking off')
  assert.ok(shops.shopSales < steady.shopSales - 0.1 && shops.moreShops > steady.moreShops + 0.1)
  assert.ok(shops.moreStock > steady.moreStock + 2)
  assert.ok(building.moreDebt > steady.moreDebt + 0.12 && building.moreProjects > steady.moreProjects + 0.3)
  assert.ok(phones.phones > steady.phones + 0.08)
})

test('hiding trouble lowers the real worth, but not what investors can see', () => {
  for (const company of play(12, 0).companies) {
    const more = company.kind === 'group' ? 6000 : 800
    const hiding: Company = { ...company, unadmitted: company.unadmitted.map((amount, i) => amount + i * more) }
    assert.ok(realWorth(hiding, 6) < realWorth(company, 6) * 0.98, company.symbol)
    assert.equal(publishedWorth(hiding, 6), publishedWorth(company, 6))
  }
})

test('good news is worth something, and bad news costs something', () => {
  const seen: Record<string, number> = {}
  for (let seed = 0; seed < 400; seed++) {
    for (const company of play(seed, 1).companies) {
      const news = newsInQuarter(company)
      if (!news) continue
      seen[news.type] = (seen[news.type] ?? 0) + 1
      const change = realWorth(company, 6) / realWorth(news.without, 6) - 1
      const isGood = news.type === 'oil find' || news.type === 'phone prices up'
      assert.ok(isGood ? change > 0 : change < 0, `seed ${seed}, ${news.type}: ${change}`)
      assert.ok(Math.abs(change) < 0.12, `seed ${seed}, ${news.type} is too big: ${change}`)
    }
  }
  for (const type of ['oil find', 'field trouble', 'phone prices up', 'refinery repairs']) assert.ok(seen[type] > 8, `${type}: ${seen[type]}`)
})

test('oil moves the oil producer a lot and the group a little, and the price is believable', () => {
  const moves = { group: [] as number[][], oil: [] as number[][] }
  for (let seed = 0; seed < 250; seed++) {
    let world = createWorld(seed)
    for (let i = 0; i < 2 * DAYS_PER_QUARTER; i++) world = nextDay(world)
    const { oil, index, shares, surprises } = world.market
    assert.equal(oil.length, index.length)
    assert.ok(Math.min(...oil) > 20 && Math.max(...oil) < 200, `seed ${seed}: $${Math.min(...oil)} to $${Math.max(...oil)}`)
    for (const { day, surprise } of surprises) {
      if (surprise !== 'oil spike') continue
      world.now.companies.forEach(({ kind }, i) => {
        if (kind !== 'group' && kind !== 'oil') return
        const { prices } = shares[i]
        moves[kind].push([prices[day] / prices[day - 1] - index[day] / index[day - 1], index[day + 20] ? prices[day + 20] / prices[day] - index[day + 20] / index[day] : 0])
      })
    }
  }
  const [oilFirst, groupFirst] = [moves.oil, moves.group].map((list) => average(list.map(([first]) => first)))
  assert.ok(oilFirst > 0.03 && oilFirst > groupFirst + 0.02, `${oilFirst} and ${groupFirst}`)
  // Buying after reading the news is too late to win much.
  assert.ok(Math.abs(average(moves.oil.map(([, later]) => later))) < 0.035)
})

test('energy shares behave like real ones on results days', () => {
  const moves: number[] = []
  for (let seed = 1; seed <= 250; seed++) {
    for (const { prices } of createWorld(seed).market.shares.slice(4, 6)) {
      for (let day = DAYS_PER_QUARTER + 1; day < prices.length; day += DAYS_PER_QUARTER) {
        moves.push(Math.abs(prices[day] / prices[day - 1] - 1) * 100)
      }
    }
  }
  moves.sort((a, b) => a - b)
  // For Reliance and ONGC, the middle move was about 2%, and 5% was rare.
  const middle = moves[Math.floor(moves.length / 2)]
  const wild = moves[Math.floor(moves.length * 0.95)]
  assert.ok(middle > 1.1 && middle < 2.5, `middle ${middle}`)
  assert.ok(wild > 3.5 && wild < 6.5, `wild ${wild}`)
})

test('reading the files helps with both companies, and nothing is certain', () => {
  const START = (HISTORY - 1) * DAYS_PER_QUARTER
  const games = Array.from({ length: 1200 }, (_, seed) => {
    let world = createWorld(seed)
    const [group, oil] = world.now.companies.filter(isEnergy) as [GroupCompany, OilCompany]
    for (let i = 0; i < 4 * DAYS_PER_QUARTER; i++) world = nextDay(world)
    const { shares, index } = world.market
    const after = (position: number) => shares[position].prices.at(-1)! / shares[position].prices[START] / (index.at(-1)! / index[START])
    const cheap = (company: GroupCompany | OilCompany, position: number) =>
      Math.log(getIndustryYears(company).at(-1)!.profit / company.shares / shares[position].prices[START])
    const [, lastWork, work] = getOilWorkYears(oil)
    const [, last, now] = getIndustryYears(group)
    const [, lastGroup, nowGroup] = getGroupWorkYears(group)
    return {
      oilAfter: after(5), groupAfter: after(4),
      oilClue: cheap(oil, 5) * 0.5 + (work.goodWells / work.wells) * 1.2 - Math.log(work.waiting / lastWork.waiting) * 0.5 - Math.log(work.marketOil) * 0.5,
      groupClue: cheap(group, 4) * 0.5 + (now.income.Shops / nowGroup.shops / (last.income.Shops / lastGroup.shops)) * 1.2
        - (now.sheet.projects / last.sheet.projects) * 0.5 + (nowGroup.bill / lastGroup.bill) * 0.8 - nowGroup.margin * 0.015,
    }
  })
  // How often a better clue than usual was followed by a better year than usual.
  const wasRight = (clue: 'oilClue' | 'groupClue', after: 'oilAfter' | 'groupAfter') => {
    const middle = (key: typeof clue | typeof after) => games.map((game) => game[key]).sort((a, b) => a - b)[games.length / 2]
    const [usualClue, usualAfter] = [middle(clue), middle(after)]
    return average(games.map((game) => Number(game[clue] > usualClue === game[after] > usualAfter)))
  }
  const oil = wasRight('oilClue', 'oilAfter')
  const group = wasRight('groupClue', 'groupAfter')
  assert.ok(oil > 0.55 && oil < 0.72, `oil: ${oil}`)
  assert.ok(group > 0.55 && group < 0.72, `group: ${group}`)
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
