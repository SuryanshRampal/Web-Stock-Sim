// Checks the banks: that their accounts add up, that their stories have the right
// effects, and that reading carefully helps without ever guaranteeing anything.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bankLooks } from '../src/data/bankLooks.ts'
import { bankProfiles } from '../src/data/banks.ts'
import { addBankQuarter, createBank, createBanks, type Bank, type BankStory } from '../src/engine/bank.ts'
import { getYears, ratios } from '../src/engine/bankAccounts.ts'
import { addQuarter, createEconomy } from '../src/engine/economy.ts'
import { makeReport } from '../src/files/bankLetters.ts'
import { annualReport, quarterlyResult } from '../src/files/bankPages.ts'
import { findProblems } from '../tools/checkBank.ts'

const HISTORY = 12

// A game's banks at the start, and again some quarters later.
function play(seed: number, quarters: number) {
  let economy = createEconomy(seed, HISTORY)
  const start = createBanks(economy, seed)
  let banks = start
  for (let i = 0; i < quarters; i++) {
    economy = addQuarter(economy)
    banks = banks.map((bank) => addBankQuarter(bank, economy))
  }
  return { economy, start, banks }
}

const lateShare = (bank: Bank, i: number) => (bank.lateLoans[i] / bank.quarters[i].grossLoans) * 100

test('the same seed gives the same banks, and another seed gives different ones', () => {
  assert.deepEqual(play(4, 4).banks, play(4, 4).banks)
  assert.notDeepEqual(play(4, 4).banks, play(5, 4).banks)
})

test('every account adds up, across 500 games that go on for five more years', () => {
  for (let seed = 0; seed < 500; seed++) {
    for (const bank of play(seed, 20).banks) {
      assert.deepEqual(findProblems(bank), [], `seed ${seed}`)
      for (const { promoters, foreign, indianFunds, public: others } of bank.owners) {
        assert.ok(Math.abs(promoters + foreign + indianFunds + others - 100) < 1e-9, `seed ${seed}`)
        assert.ok(others > 0, `seed ${seed}`)
      }
    }
  }
})

test('the check for mistakes really does find one', () => {
  const [bank] = play(1, 0).banks
  const broken = structuredClone(bank)
  broken.quarters[5].sheet.deposits += 1
  assert.ok(findProblems(broken).length > 0)
})

test('adding a quarter leaves the original bank alone', () => {
  const { economy, start } = play(2, 1)
  const before = structuredClone(start[0])
  addBankQuarter(start[0], economy)
  assert.deepEqual(start[0], before)
})

test('a bank cannot get ahead of the economy', () => {
  const economy = createEconomy(3, HISTORY)
  assert.throws(() => addBankQuarter(createBanks(economy, 3)[0], economy))
})

test('each story shows up in the accounts, on average', () => {
  const average = (story: BankStory, measure: (bank: Bank) => number) => {
    let total = 0
    for (let seed = 0; seed < 300; seed++) {
      total += measure(createBank(bankProfiles[seed % 2], createEconomy(seed, HISTORY), seed, story))
    }
    return total / 300
  }
  const yearRatios = (bank: Bank, y: number) => {
    const year = getYears(bank)[y]
    return ratios(year, year.before, bank.shares, 1)
  }
  const loanGrowth = (bank: Bank) => {
    const [, last, now] = getYears(bank)
    return (now.grossLoans / last.grossLoans - 1) * 100
  }
  const coverChange = (bank: Bank) => yearRatios(bank, 2).cover - yearRatios(bank, 0).cover
  const lateChange = (bank: Bank) => lateShare(bank, 11) - lateShare(bank, 3)

  assert.ok(average('growing too fast', loanGrowth) > average('steady', loanGrowth) + 5)
  assert.ok(average('quietly weakening', lateChange) > average('steady', lateChange) + 0.5)
  assert.ok(average('quietly weakening', coverChange) < -2)
  assert.ok(average('recovering', coverChange) > 4)
})

test('careful reading beats the headline number, but is never certain', () => {
  let shocks = 0
  let careful = 0
  let headline = 0
  for (let seed = 0; seed < 1500; seed++) {
    const { start, banks } = play(seed, 4)
    // Did a bank have a quarter next year with less than 75% of its usual profit?
    const shocked = banks.map((bank) => {
      const usual = getYears(bank)[2].profit / 4
      return bank.quarters.slice(HISTORY).some((quarter) => quarter.profit < usual * 0.75)
    })
    if (shocked[0] === shocked[1]) continue
    const bad = start[shocked[0] ? 0 : 1]
    const good = start[shocked[0] ? 1 : 0]
    const lateRise = (bank: Bank) => lateShare(bank, 11) - lateShare(bank, 3)
    const badLoans = (bank: Bank) => bank.quarters[11].badLoans / bank.quarters[11].grossLoans
    shocks++
    if (lateRise(good) < lateRise(bad)) careful++
    if (badLoans(good) < badLoans(bad)) headline++
  }
  assert.ok(shocks > 100)
  assert.ok(careful / shocks > 0.6 && careful / shocks < 0.85, `careful: ${careful} of ${shocks}`)
  assert.ok(careful > headline * 1.2, `careful ${careful}, headline ${headline}`)
})

test('the files never show a missing number or give the story away', () => {
  for (let seed = 0; seed < 200; seed++) {
    const { economy, banks } = play(seed, 4)
    for (const bank of banks) {
      const look = bankLooks[bank.symbol]
      const pages = [
        ...annualReport(makeReport(bank, economy, look, 2), 2),
        ...annualReport(makeReport(bank, economy, look, 3), 3),
        ...quarterlyResult(makeReport(bank, economy, look, 2), 12 + (seed % 4)),
      ].join('')
      assert.doesNotMatch(pages, /undefined|NaN|Infinity|\[object/, `seed ${seed}`)
      for (const { story } of bank.stories) {
        // "steady" is left out because it is an ordinary word that a letter may use.
        if (story !== 'steady') assert.ok(!pages.includes(story), `seed ${seed}: ${story}`)
      }
    }
  }
})
