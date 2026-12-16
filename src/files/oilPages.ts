// What is special about an oil producer's files: how much it pumps, what it was paid, and
// how much is left in the ground.

import { EXTRA_TAX_ABOVE, getOilWorkYears, type OilCompany, type OilYearWork } from '../engine/oilCompany.ts'
import { decimal, inBrackets, one, whole, type Business } from './industryPages.ts'
import { rupees, table } from './pages.ts'

const perBarrel = (costs: Record<string, number>, pumped: number) =>
  ((costs.Staff + costs['Running the wells and pipelines']) * 10) / pumped

export function oilBusiness(company: OilCompany): Business<OilYearWork> {
  const { work, openingReserves } = company
  return {
    labels: {
      lost: 'Wells that found nothing', oneOff: 'One-time profit from selling part of a field',
      plant: 'Wells, platforms and pipelines', stock: 'Oil in tanks, and spare parts', promoters: 'Promoters (the government)',
    },
    quarters: work.map((quarter, i) => ({ ...quarter, reservesBefore: work[i - 1]?.reserves ?? openingReserves })),
    years: getOilWorkYears(company),
    workTitle: 'The work',
    work: [
      { format: decimal(1), rows: [['Oil pumped, in millions of barrels', (w) => w.oil / 1000]] },
      { format: whole, rows: [['Gas pumped, in millions of cubic metres', (w) => w.gas]] },
      { format: rupees, rows: [
        ['Dollars received for a barrel of oil', (w) => w.oilPrice], ['Rupees received for a cubic metre of gas', (w) => w.gasPrice]] },
      { format: whole, rows: [
        ['Oil and gas together, counted as millions of barrels', (w) => w.pumped],
        ['New oil and gas found, in millions of barrels', (w) => w.found],
        ['Still in the ground (reserves), in millions of barrels', (w) => w.reserves]] },
    ],
    closerTitle: 'Oil and gas',
    closer: (years, head) => `
      ${table(head('In the ground, in millions of barrels'), years, [
        { format: inBrackets, rows: [
          ['At the start of the year', ({ work: w }) => w.reservesBefore], ['New oil and gas found', ({ work: w }) => w.found],
          ['Pumped out', ({ work: w }) => -w.pumped], ['At the end of the year', ({ work: w }) => w.reserves, 'total']] },
        { format: decimal(1), rows: [['Years it would last at this pace', ({ work: w }) => w.reserves / w.pumped]] },
        { format: one, rows: [['New oil found, for every 100 barrels pumped', ({ work: w }) => (w.found / w.pumped) * 100]] },
      ], 'tight').replaceAll('%', '')}
      <div style="height: 3mm"></div>
      ${table(head('Looking for more'), years, [
        { format: whole, rows: [['Wells drilled', ({ work: w }) => w.wells], ['Wells that found oil or gas', ({ work: w }) => w.goodWells]] },
        { rows: [['Spent on wells we are still checking (₹ crore)', ({ work: w }) => w.waiting]] },
      ], 'tight')}
      <div style="height: 3mm"></div>
      ${table(head('Pumping and selling'), years, [
        { format: decimal(1), rows: [['Oil pumped, in millions of barrels', ({ work: w }) => w.oil / 1000]] },
        { format: whole, rows: [['Gas pumped, in millions of cubic metres', ({ work: w }) => w.gas]] },
        { format: rupees, rows: [
          ['Dollars received for a barrel of oil', ({ work: w }) => w.oilPrice],
          ['Rupees received for a cubic metre of gas', ({ work: w }) => w.gasPrice]] },
        { format: whole, rows: [['Rupees it cost to pump a barrel', ({ work: w, year }) => perBarrel(year.costs, w.pumped)]] },
      ], 'tight')}`,
    eightQuarters: [
      { rows: [['Net profit (₹ crore)', ({ quarter }) => quarter.profit]] },
      { format: decimal(0), rows: [
        ['Dollars for a barrel', ({ work: w }) => w.oilPrice], ['Pumped (million barrels)', ({ work: w }) => w.pumped],
        ['Found (million barrels)', ({ work: w }) => w.found],
        ['Rupees to pump a barrel', ({ work: w, quarter }) => perBarrel(quarter.costs, w.pumped)]] },
    ],
    notes: [
      'Gas is counted together with oil by the energy in it. A million cubic metres of gas holds as much as 6,300 barrels of oil.',
      'The cost of a well is a loss when the well finds nothing. Until the company has checked a well, its cost is counted with the unfinished projects.',
      `The government takes part of every sale as a royalty. It also takes half of any oil price above $${EXTRA_TAX_ABOVE} a barrel.`,
    ],
    writeOff: (amount) => `the company gave up on ₹${amount} crore of wells that were drilled earlier. They found nothing worth pumping.`,
    news: (index) => [
      ...(company.bigFinds[index] > 0 ? [`the company found a new field under the sea, with about ${whole(company.bigFinds[index])} million barrels of oil and gas.`] : []),
      ...(company.outputCuts[index] > 0 ? [`trouble at an old field cut the oil it pumps by ${one(company.outputCuts[index])}.`] : []),
    ],
  }
}

