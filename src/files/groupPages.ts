// What is special about the group's files: what its fuel, phone and shop businesses each
// did, and how much of the profit came from each one.

import { getGroupWorkYears, type GroupCompany, type GroupWork } from '../engine/groupCompany.ts'
import type { IndustryQuarter } from '../engine/industryAccounts.ts'
import { decimal, one, whole, type Business } from './industryPages.ts'
import { rupees, table } from './pages.ts'

const earned = (w: GroupWork) => w.fuelProfit + w.phoneProfit + w.shopProfit
const perShop = (w: GroupWork, { income }: IndustryQuarter) => income.Shops / w.shops

export function groupBusiness(company: GroupCompany): Business<GroupWork> {
  return {
    labels: {
      lost: 'Projects and goods given up on', oneOff: 'One-time profit from selling a small business',
      plant: 'Refinery, phone network and shops', stock: 'Oil, goods and other stock', promoters: 'Promoters (the founding group)',
    },
    quarters: company.work,
    years: getGroupWorkYears(company),
    workTitle: 'The three businesses',
    work: [
      { rows: [
        ['Fuel earned, before wear and tear (₹ crore)', (w) => w.fuelProfit], ['Phones earned', (w) => w.phoneProfit],
        ['Shops earned', (w) => w.shopProfit]] },
      { format: rupees, rows: [['Dollars earned on a barrel, after paying for the oil', (w) => w.margin]] },
      { format: decimal(1), rows: [['Phone customers, in crores', (w) => w.customers / 100]] },
      { format: whole, rows: [['Rupees each one pays in a month', (w) => w.bill], ['Number of shops', (w) => w.shops]] },
    ],
    closerTitle: 'The three businesses',
    closer: (years, head) => `
      ${table(head('Earned before wear and tear, ₹ crore'), years, [
        { rows: [
          ['Fuel and plastics', ({ work: w }) => w.fuelProfit], ['Phone network', ({ work: w }) => w.phoneProfit],
          ['Shops', ({ work: w }) => w.shopProfit], ['Together', ({ work: w }) => earned(w), 'total']] },
        { title: 'How much of it came from', format: one, rows: [
          ['Fuel and plastics', ({ work: w }) => (w.fuelProfit / earned(w)) * 100],
          ['Phone network', ({ work: w }) => (w.phoneProfit / earned(w)) * 100],
          ['Shops', ({ work: w }) => (w.shopProfit / earned(w)) * 100]] },
      ], 'tight')}
      <div style="height: 3mm"></div>
      ${table(head('A closer look'), years, [
        { title: 'Fuel and plastics', format: whole, rows: [['Millions of barrels of oil used', ({ work: w }) => w.barrels / 1000]] },
        { format: rupees, rows: [['Dollars earned on a barrel, after paying for the oil', ({ work: w }) => w.margin]] },
        { title: 'Phone network', format: decimal(1), rows: [['Customers, in crores', ({ work: w }) => w.customers / 100]] },
        { format: whole, rows: [['Rupees each one pays in a month', ({ work: w }) => w.bill]] },
        { title: 'Shops', format: whole, rows: [['Number of shops', ({ work: w }) => w.shops]] },
        { format: rupees, rows: [
          ['Sales of an average shop (₹ crore)', ({ work: w, year }) => perShop(w, year)],
          ['Earned on every ₹100 of sales', ({ work: w, year }) => (w.shopProfit / year.income.Shops) * 100]] },
      ], 'tight')}`,
    eightQuarters: [
      { rows: [
        ['Net profit (₹ crore)', ({ quarter }) => quarter.profit], ['Fuel earned', ({ work: w }) => w.fuelProfit],
        ['Phones earned', ({ work: w }) => w.phoneProfit], ['Shops earned', ({ work: w }) => w.shopProfit]] },
      { format: decimal(1), rows: [['Dollars on a barrel', ({ work: w }) => w.margin]] },
      { format: decimal(2), rows: [['Sales per shop (₹ crore)', ({ work: w, quarter }) => perShop(w, quarter)]] },
    ],
    notes: [
      'Shops sell the most in the third quarter, because of the festivals. It is best to compare a quarter with the same one a year before.',
      'A project starts to wear out, and its interest starts to lower the profit, only once it is finished.',
    ],
    writeOff: (amount) => `the company gave up on ₹${amount} crore of projects and goods that are no longer worth what they cost.`,
    news: (index) => [
      ...(company.priceRises[index] > 0 ? [`the company raised its phone prices by ${one(company.priceRises[index])}.`] : []),
      ...(company.repairs[index] > 0 ? [`part of the refinery was shut for repairs, so it used ${one(company.repairs[index])} less oil than usual.`] : []),
    ],
  }
}
