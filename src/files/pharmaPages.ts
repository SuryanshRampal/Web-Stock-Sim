// What is special about a medicine company's files: what it sells in the US, what is still
// waiting for approval, and what inspectors found in its factories.

import { getPharmaWorkYears, type PharmaCompany, type PharmaWork } from '../engine/pharmaCompany.ts'
import type { IndustryQuarter } from '../engine/industryAccounts.ts'
import { decimal, one, whole, type Business } from './industryPages.ts'
import { table } from './pages.ts'

const US_COPIES = 'The US, copies of older medicines'
const US_NEW = 'The US, new medicines of our own'
export const researchShare = (work: PharmaWork, period: IndustryQuarter) => (work.research / period.revenue) * 100
// How long customers take to pay. A quarter has 91 days, and a year has four quarters.
export const daysToPay = (period: IndustryQuarter, quarters: 1 | 4) => (period.sheet.customers / period.revenue) * 91 * quarters

export function pharmaBusiness(company: PharmaCompany): Business<PharmaWork> {
  return {
    labels: {
      lost: 'Medicines that failed in testing', oneOff: 'One-time profit from selling a factory or a brand',
      plant: 'Factories, laboratories and rights to medicines', stock: 'Medicines and ingredients in stock',
      promoters: 'Promoters (the founding group)',
    },
    quarters: company.work,
    years: getPharmaWorkYears(company),
    workTitle: 'The work',
    work: [
      { format: whole, rows: [['Sales in the US, in millions of dollars', (w) => w.dollars]] },
      { format: one, rows: [['Our biggest copied medicine, as a share of US sales', (w) => w.biggestShare]] },
      { format: whole, rows: [
        ['Medicines approved in the US', (w) => w.approved], ['Medicines waiting for US approval', (w) => w.waiting],
        ['Factory problems found by inspectors, not fixed yet', (w) => w.problems]] },
    ],
    closerTitle: 'Our medicines',
    closer: (years, head) => `
      ${table(head('Selling in the US'), years, [
        { format: whole, rows: [['Sales, in millions of dollars', ({ work }) => work.dollars]] },
        { rows: [['Copies of older medicines (₹ crore)', ({ year }) => year.income[US_COPIES]], ['New medicines of our own (₹ crore)', ({ year }) => year.income[US_NEW]]] },
        { format: one, rows: [['Our biggest copied medicine, as a share of US sales', ({ work }) => work.biggestShare]] },
      ], 'tight')}
      <div style="height: 3mm"></div>
      ${table(head('Medicines on the way'), years, [
        { rows: [['Spent on research (₹ crore)', ({ work }) => work.research]] },
        { format: one, rows: [['Spent on research, as a share of revenue', ({ work, year }) => researchShare(work, year)]] },
        { format: whole, rows: [['Medicines approved in the US this year', ({ work }) => work.approved], ['Waiting for US approval at the end of the year', ({ work }) => work.waiting]] },
      ], 'tight')}
      <div style="height: 3mm"></div>
      ${table(head('Factories and customers'), years, [
        { format: whole, rows: [
          ['Factory problems found by inspectors, not fixed yet', ({ work }) => work.problems],
          ['Days customers take to pay us', ({ year }) => daysToPay(year, 4)]] },
        { rows: [['Medicines sent back (₹ crore)', ({ year }) => year.costs['Medicines sent back']]] },
      ], 'tight')}`,
    eightQuarters: [
      { rows: [['Net profit (₹ crore)', ({ quarter }) => quarter.profit]] },
      { format: whole, rows: [['US sales ($ million)', ({ work }) => work.dollars]] },
      { format: decimal(1), rows: [
        ['Biggest copy, % of US sales', ({ work }) => work.biggestShare],
        ['Research, % of revenue', ({ work, quarter }) => researchShare(work, quarter)]] },
      { format: whole, rows: [
        ['Waiting for approval', ({ work }) => work.waiting], ['Factory problems open', ({ work }) => work.problems],
        ['Days customers take to pay', ({ quarter }) => daysToPay(quarter, 1)]] },
    ],
    notes: [
      'A medicine counts as sold when it leaves for a wholesaler or a shop, even if no patient has bought it yet. If it comes back, the cost is shown as medicines sent back.',
      'Research is a cost in the year we spend the money. Rights to medicines that we bought are counted with the factories, and unfinished tests with the projects.',
      'An older medicine may be copied once its protection ends. For a while only a few companies may sell the copy, and it earns far more than it does later.',
    ],
    writeOff: (amount) => `shops and wholesalers sent back ₹${amount} crore of medicines that had been counted as sold earlier.`,
    news: (index) => [
      ...(company.approvals[index] > 0 ? ['the US regulator approved an important new medicine of ours.'] : []),
      ...(company.factoryCuts[index] > 0 ? [`US inspectors found problems at one of our factories. Our US sales of copies are ${one(company.factoryCuts[index])} lower while we fix them.`] : []),
      ...(company.copied[index] > 0 ? ['other companies were allowed to sell copies of our biggest US medicine too, so its price is falling quickly.'] : []),
      ...(company.failures[index] > 0 ? [`the company gave up on a medicine that failed in testing, at a cost of ₹${whole(company.failures[index])} crore.`] : []),
    ],
  }
}
