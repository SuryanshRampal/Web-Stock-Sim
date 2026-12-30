// Checks the reasons given for a price move after results.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DAYS_PER_QUARTER } from '../src/engine/calendar.ts'
import { surprise } from '../src/engine/companyNews.ts'
import { explainResult } from '../src/engine/resultReasons.ts'
import { FIRST_GAME, FIRST_START, worldOn } from '../src/engine/today.ts'

const worlds = [FIRST_GAME, 1001, 1002, 1003, 1004, 1005].map((game) => worldOn(game, FIRST_START + 1))
// Every company's results that have a year before them, and what we say for a rise and a fall.
const all = worlds.flatMap(({ now, market }) => now.companies.flatMap((company, i) =>
  company.quarters.slice(4).map((_, index) => {
    const quarter = index + 4
    const explain = (rose: boolean) => explainResult(company, market.shares[i], quarter * DAYS_PER_QUARTER, rose)
    return { company, quarter, forecast: market.shares[i].forecasts[quarter], rise: explain(true), fall: explain(false) }
  })))

test('every result has a clear sentence, and never the same reason for a rise and a fall', () => {
  for (const { rise, fall } of all) {
    for (const text of [rise, fall]) {
      assert.match(text, /^(Likely reason: .+\.|The results don’t show why\. .+)$/)
      assert.doesNotMatch(text, /NaN|undefined|null|Infinity/)
    }
    assert.notEqual(rise, fall)
  }
})

test('profit that was as expected is never the reason', () => {
  for (const { company, quarter, forecast, rise, fall } of all) {
    if (surprise(company.quarters[quarter].profit, forecast) !== 'as expected') continue
    assert.doesNotMatch(rise + fall, /people expected/)
  }
})

test('a fall is only blamed on bad news, and a rise on good news', () => {
  let checked = 0
  for (const { company, quarter, rise, fall } of all) {
    if (company.kind !== 'it') continue
    const deals = company.quarters.slice(quarter - 4, quarter + 1).map(({ newDeals }) => newDeals)
    const usual = (deals[0] + deals[1] + deals[2] + deals[3]) / 4
    if (/new deals/.test(fall)) { assert.ok(deals[4] < usual); checked++ }
    if (/new deals/.test(rise)) { assert.ok(deals[4] > usual); checked++ }
  }
  assert.ok(checked > 10)
})
