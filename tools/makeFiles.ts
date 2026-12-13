// Makes the files for one game: every company with accounts, at the start and a year later.
// Run it with: npm run files -- 7   (any whole number, and each one is a different game)
//
// It doesn't say what the hidden stories are. Add "--reveal" to see them.

import { join } from 'node:path'
import { addCompanyQuarter, createCompanies } from '../src/engine/company.ts'
import { addQuarter, createEconomy } from '../src/engine/economy.ts'
import { annualFile, resultsFile, type CompanyFile } from '../src/files/companyFiles.ts'
import { annualName, quarterName } from '../src/files/pages.ts'
import { findProblems } from './checkAccounts.ts'
import { makePdfs, type FileToMake } from './makePdf.ts'

const HISTORY = 12 // three years before the game starts
const seed = Number(process.argv[2])
if (!Number.isInteger(seed)) throw new Error('Choose a game number, for example: npm run files -- 7')

let economy = createEconomy(seed, HISTORY)
let companies = createCompanies(economy, seed)
for (let i = 0; i < 4; i++) {
  economy = addQuarter(economy)
  companies = companies.map((company) => addCompanyQuarter(company, economy))
}

const files = companies.flatMap((company): FileToMake[] => {
  const problems = findProblems(company)
  if (problems.length > 0) throw new Error(`The accounts don't add up:\n${problems.join('\n')}`)
  const short = company.name.split(' ')[0]
  const named = (name: string, file: CompanyFile) => ({ ...file, name: `${short}-${name}`, title: `${file.title} (simulated)` })
  // Annual reports for the last full year and the one after, and the four results in between.
  return [
    ...[2, 3].map((year) => named(`annual-report-${annualName(year)}`, annualFile(company, economy, year))),
    ...[12, 13, 14, 15].map((index) => named(`results-${quarterName(index)}`, resultsFile(company, economy, index))),
  ]
})

const folder = join(import.meta.dirname, `../game-files/game-${seed}`)
makePdfs(folder, files)
console.log(`\nThey are in game-files/game-${seed}`)

if (process.argv.includes('--reveal')) {
  for (const company of companies) {
    const stories = company.stories.map(({ story, startedAt }) => `${story} (from ${quarterName(startedAt)})`)
    console.log(`${company.name}: ${stories.join(', then ')}. ${company.bossStyle} boss.`)
  }
}
