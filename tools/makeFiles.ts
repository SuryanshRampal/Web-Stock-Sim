// Makes the files for one game: both banks, at the start and a year later.
// Run it with: npm run files -- 7   (any whole number, and each one is a different game)
//
// It doesn't say what the hidden stories are. Add "--reveal" to see them.

import { join } from 'node:path'
import { bankLooks } from '../src/data/bankLooks.ts'
import { addBankQuarter, createBanks } from '../src/engine/bank.ts'
import { addQuarter, createEconomy } from '../src/engine/economy.ts'
import { makeReport } from '../src/files/bankLetters.ts'
import { annualName, annualReport, quarterlyResult, quarterName } from '../src/files/bankPages.ts'
import { findProblems } from './checkBank.ts'
import { makePdfs, type FileToMake } from './makePdf.ts'

const HISTORY = 12 // three years before the game starts
const seed = Number(process.argv[2])
if (!Number.isInteger(seed)) throw new Error('Choose a game number, for example: npm run files -- 7')

let economy = createEconomy(seed, HISTORY)
let banks = createBanks(economy, seed)
for (let i = 0; i < 4; i++) {
  economy = addQuarter(economy)
  banks = banks.map((bank) => addBankQuarter(bank, economy))
}

const files: FileToMake[] = banks.flatMap((bank) => {
  const problems = findProblems(bank)
  if (problems.length > 0) throw new Error(`The accounts don't add up:\n${problems.join('\n')}`)
  const look = bankLooks[bank.symbol]
  const short = bank.name.split(' ')[0]

  // Annual reports for the last full year and the one after, and the four results in between.
  const annual = [2, 3].map((year): FileToMake => ({
    name: `${short}-annual-report-${annualName(year)}`,
    title: `${bank.name}: annual report ${annualName(year)} (simulated)`,
    look,
    pages: annualReport(makeReport(bank, economy, look, year), year),
  }))
  const results = [12, 13, 14, 15].map((index): FileToMake => ({
    name: `${short}-results-${quarterName(index)}`,
    title: `${bank.name}: results for ${quarterName(index)} (simulated)`,
    look,
    pages: quarterlyResult(makeReport(bank, economy, look, 2), index),
  }))
  return [...annual, ...results]
})

const folder = join(import.meta.dirname, `../game-files/game-${seed}`)
makePdfs(folder, files)
console.log(`\nThey are in game-files/game-${seed}`)

if (process.argv.includes('--reveal')) {
  for (const bank of banks) {
    const stories = bank.stories.map(({ story, startedAt }) => `${story} (from ${quarterName(startedAt)})`)
    console.log(`${bank.name}: ${stories.join(', then ')}. ${bank.bossStyle} boss.`)
  }
}
