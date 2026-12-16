// Checks Suno Pharma and Cypla: that their accounts add up, that their stories leave clues,
// and that news about medicines moves their shares without giving anybody an easy win.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pharmaProfiles } from '../src/data/pharmaCompanies.ts'
import { DAYS_PER_QUARTER } from '../src/engine/calendar.ts'
import { addCompanyQuarter, createCompanies, newsInQuarter, publishedWorth, realWorth, type Company } from '../src/engine/company.ts'
import { allNews, pastNews } from '../src/engine/companyNews.ts'
import { addQuarter, createEconomy } from '../src/engine/economy.ts'
import { getIndustryYears } from '../src/engine/industryAccounts.ts'
import { createPharmaCompany, getPharmaWorkYears, type PharmaCompany, type PharmaStory } from '../src/engine/pharmaCompany.ts'
import { FIRST_START, worldOn } from '../src/engine/today.ts'
import { createWorld, HISTORY, nextDay } from '../src/engine/world.ts'
import { annualFile, resultsFile } from '../src/files/companyFiles.ts'
import { findProblems } from '../tools/checkAccounts.ts'

const isPharma = (company: Company): company is PharmaCompany => company.kind === 'pharma'

// A game's two medicine companies at the start, and again some quarters later.
function play(seed: number, quarters: number) {
  let economy = createEconomy(seed, HISTORY)
  const start = createCompanies(economy, seed).filter(isPharma)
  let companies: Company[] = start
  for (let i = 0; i < quarters; i++) {
    economy = addQuarter(economy)
    companies = companies.map((company) => addCompanyQuarter(company, economy))
  }
  return { economy, start, companies: companies.filter(isPharma) }
}

const average = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length
const middle = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

test('the same seed gives the same medicine companies, and another seed gives different ones', () => {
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
      for (const { waiting, approved, problems, biggestShare } of company.work) {
        assert.ok(waiting > 0 && approved >= 0 && problems >= 0 && problems < 45, `seed ${seed}`)
        assert.ok(biggestShare > 0 && biggestShare < 65, `seed ${seed}: ${biggestShare}`)
      }
    }
  }
})

test('adding a quarter leaves the original company alone', () => {
  const { economy, start } = play(2, 1)
  const before = structuredClone(start)
  start.forEach((company) => addCompanyQuarter(company, economy))
  assert.deepEqual(start, before)
})

// What one story looks like in the accounts of the third year, on average.
function usual(story: PharmaStory) {
  const seen = Array.from({ length: 250 }, (_, seed) => {
    const company = createPharmaCompany(pharmaProfiles[seed % 2], createEconomy(seed, HISTORY), seed, story)
    const [firstWork, , work] = getPharmaWorkYears(company)
    const [first, , now] = getIndustryYears(company)
    const daysToPay = (year: typeof now) => (year.sheet.customers / year.revenue) * 364
    return {
      research: work.research / now.revenue / (firstWork.research / first.revenue), waiting: work.waiting / firstWork.waiting,
      problems: work.problems, biggest: work.biggestShare, margin: now.operatingProfit / now.revenue,
      slower: daysToPay(now) - daysToPay(first), ownNew: now.income['The US, new medicines of our own'] / first.income['The US, new medicines of our own'],
    }
  })
  return Object.fromEntries(Object.keys(seen[0]).map((key) => [key, average(seen.map((item) => item[key as 'margin']))])) as (typeof seen)[0]
}

test('each story leaves clues, and cutting corners makes the profit look better', () => {
  const steady = usual('steady')
  const corners = usual('cutting corners')
  const lucky = usual('one lucky medicine')
  const coming = usual('new medicines on the way')
  assert.ok(corners.margin > steady.margin + 0.005, 'it looks healthier than it is')
  assert.ok(corners.problems > steady.problems + 4 && corners.slower > steady.slower + 3)
  assert.ok(corners.research < steady.research - 0.1 && corners.waiting < steady.waiting - 0.05)
  assert.ok(lucky.margin > steady.margin + 0.01 && lucky.biggest > steady.biggest * 2)
  assert.ok(coming.margin < steady.margin, 'the work costs money before it earns any')
  assert.ok(coming.research > steady.research + 0.1 && coming.ownNew > steady.ownNew + 0.1)
})

test('hiding trouble lowers the real worth, but not what investors can see', () => {
  for (const company of play(12, 0).companies) {
    const hiding: Company = { ...company, unadmitted: company.unadmitted.map((amount, i) => amount + i * 150) }
    assert.ok(realWorth(hiding, 6) < realWorth(company, 6) * 0.98, company.symbol)
    assert.equal(publishedWorth(hiding, 6), publishedWorth(company, 6))
  }
})

test('good news is worth something, and bad news costs something', () => {
  const seen: Record<string, number> = {}
  for (let seed = 0; seed < 600; seed++) {
    for (const company of play(seed, 1).companies) {
      const news = newsInQuarter(company)
      if (!news) continue
      seen[news.type] = (seen[news.type] ?? 0) + 1
      const change = publishedWorth(company, 6) / publishedWorth(news.without, 6) - 1
      assert.ok(news.type === 'new medicine' ? change > 0 : change < 0, `seed ${seed}, ${news.type}: ${change}`)
      assert.ok(Math.abs(change) < 0.35, `seed ${seed}, ${news.type} is too big: ${change}`)
    }
  }
  for (const type of ['new medicine', 'factory problems', 'medicine copied']) assert.ok(seen[type] > 8, `${type}: ${seen[type]}`)
})

test('news from the US moves both medicine shares at once, and reading it is too late', () => {
  const first: number[] = []
  const later: number[] = []
  for (let seed = 0; seed < 400; seed++) {
    let world = createWorld(seed)
    for (let i = 0; i < DAYS_PER_QUARTER; i++) world = nextDay(world)
    const { shares, index, medicineNews } = world.market
    for (const { day, news } of medicineNews) {
      const good = news === 'easier approvals' ? 1 : -1
      for (const { prices } of shares.slice(6)) {
        first.push(good * (prices[day] / prices[day - 1] - index[day] / index[day - 1]))
        if (day + 20 < index.length) later.push(good * (prices[day + 20] / prices[day] - index[day + 20] / index[day]))
      }
    }
  }
  assert.ok(first.length > 400)
  assert.ok(average(first) > 0.025 && average(first) < 0.045, `${average(first)}`)
  assert.ok(Math.abs(average(later)) < 0.012, `${average(later)}`)
})

test('medicine news is on the desk and on both company pages, and nowhere else', () => {
  const day = FIRST_START + 120
  const game = Array.from({ length: 50 }, (_, i) => i).find((i) => worldOn(i, day).market.medicineNews.some((item) => item.day > day - 200))!
  const stories = allNews(game, day).filter((story) => story.about === 'sector')
  assert.ok(stories.length > 0 && stories.every((story) => story.name === 'Pharma' && story.reaction !== null))
  const onPage = (symbol: string) => pastNews(worldOn(game, day), symbol, 500).filter((story) => story.about === 'sector').length
  assert.deepEqual(['SUNOPHARMA', 'CYPLA', 'HDBCBANK', 'ONGS'].map(onPage), [stories.length, stories.length, 0, 0])
})

test('medicine shares behave like real ones on results days', () => {
  const moves: number[] = []
  for (let seed = 1; seed <= 250; seed++) {
    for (const { prices } of createWorld(seed).market.shares.slice(6)) {
      for (let day = DAYS_PER_QUARTER + 1; day < prices.length; day += DAYS_PER_QUARTER) {
        moves.push(Math.abs(prices[day] / prices[day - 1] - 1) * 100)
      }
    }
  }
  moves.sort((a, b) => a - b)
  // For Sun Pharma and Cipla, the middle move was about 2.6%, and one in twenty passed 8%.
  const wild = moves[Math.floor(moves.length * 0.95)]
  assert.ok(middle(moves) > 1.5 && middle(moves) < 3, `middle ${middle(moves)}`)
  assert.ok(wild > 5 && wild < 9, `wild ${wild}`)
})

test('reading the files helps, profit growth alone does not, and nothing is certain', () => {
  const START = (HISTORY - 1) * DAYS_PER_QUARTER
  const games = Array.from({ length: 1200 }, (_, seed) => {
    let world = createWorld(seed)
    const companies = world.now.companies.filter(isPharma)
    for (let i = 0; i < 4 * DAYS_PER_QUARTER; i++) world = nextDay(world)
    const { shares, index } = world.market
    return companies.map((company, i) => {
      const { prices } = shares[6 + i]
      const [, last, now] = getIndustryYears(company)
      const [firstWork, , work] = getPharmaWorkYears(company)
      return {
        after: prices.at(-1)! / prices[START] / (index.at(-1)! / index[START]),
        growth: now.profit / last.profit,
        clues: Math.log(now.profit / company.shares / prices[START]) * 1.2 + Math.log(work.research / now.revenue) * 1.2
          + Math.log(work.waiting / firstWork.waiting) * 0.6 - work.problems * 0.03 - work.biggestShare * 0.012,
      }
    })
  })
  for (const i of [0, 1]) {
    const list = games.map((game) => game[i])
    // How often a better sign than usual was followed by a better year than usual.
    const wasRight = (sign: 'clues' | 'growth') => {
      const [usualSign, usualAfter] = [middle(list.map((item) => item[sign])), middle(list.map((item) => item.after))]
      return average(list.map((item) => Number(item[sign] > usualSign === item.after > usualAfter)))
    }
    assert.ok(wasRight('clues') > 0.56 && wasRight('clues') < 0.74, `clues: ${wasRight('clues')}`)
    assert.ok(wasRight('growth') > 0.4 && wasRight('growth') < 0.56, `growth: ${wasRight('growth')}`)
  }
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
