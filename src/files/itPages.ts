// Builds an IT company's files as web pages: a one-page quarterly result and an annual
// report. It only turns numbers into pages. The words come from itLetters.ts.

import { getItYears, itRatios, type ItQuarter, type ItYear } from '../engine/itAccounts.ts'
import type { ItCompany } from '../engine/itCompany.ts'
import {
  buildAnnualReport, chart, crore, dividendNote, ORDER, page, percent, quarterEnd, quarterName, quartersOfYear, rupees,
  shortDate, shortYear, table, withoutEmpty, yearName, type Group, type Look, type Row, type Words,
} from './pages.ts'

export interface ItReport {
  company: ItCompany
  look: Look
  words: (years: ItYearView[]) => Words // the written parts of the annual report
}

// One year's accounts with its ratios. Annual reports always show three.
export interface ItYearView {
  year: ItYear
  ratios: ReturnType<typeof itRatios> & { dividend: number }
}

type Ratios = ReturnType<typeof itRatios>

const one = percent(1)
const whole = (value: number) => value.toLocaleString('en-IN')
const times = (value: number) => value.toFixed(2)
const days = (value: number) => `${value.toFixed(0)} days`

// ---------- Rows used in both files ----------

const incomeRows: Group<ItQuarter>[] = [
  { title: 'Income', rows: [
    ['Revenue from work for clients', (p) => p.revenue, 'total'],
    ['Interest on savings and investments', (p) => p.interest],
    ['Profit from selling an office building', (p) => p.oneOff],
    ['Other income', (p) => p.otherIncome, 'total'],
  ] },
  { title: 'Costs', rows: [
    ['Staff', (p) => p.staff],
    ['Outside workers (subcontractors)', (p) => p.subcontractors],
    ['Offices, travel, software and other running costs', (p) => p.otherCosts],
    ['Wear and tear on equipment (depreciation)', (p) => p.depreciation],
    ['Set aside for work clients may not pay for', (p) => p.unpaidCharge],
    ['Running costs', (p) => p.costs, 'total'],
  ] },
  { title: 'Profit', rows: [
    ['Operating profit (revenue less running costs)', (p) => p.operatingProfit],
    ['Profit before tax', (p) => p.beforeTax],
    ['Tax', (p) => p.tax],
    ['Net profit', (p) => p.profit, 'total'],
  ] },
]

// Ratios for a single quarter, at a yearly rate.
const quarterRatios = ({ quarters, opening, shares }: ItCompany, index: number) =>
  itRatios(quarters[index], quarters[index - 1] ?? opening, shares, 4)

// An ordinary amount is set aside in every quarter. Only an unusually large one gets a note.
const writeOffNote = (amount: number, when: string) => amount > 0
  ? [`${when} the company gave up on ₹${crore(amount)} crore of work it had counted as revenue earlier, because clients did not agree to pay for it.`]
  : []

// ---------- Quarterly result: one page ----------

// It needs at least a year of history behind it, to compare with.
export function itQuarterlyResult({ company, look }: ItReport, index: number): string[] {
  const { quarters, shares } = company
  const years = getItYears({ ...company, quarters: quarters.slice(0, index + 1) })
  const lastYear = years.at(-1)!
  const shown = [index, index - 1, index - 4]
  const periods: ItQuarter[] = [...shown.map((i) => quarters[i]), lastYear]
  const ratiosShown: Ratios[] = [
    ...shown.map((i) => quarterRatios(company, i)), itRatios(lastYear, lastYear.before, shares, 1),
  ]
  const head = [
    '₹ crore', ...shown.map((i) => `Quarter to<br>${shortDate(i)}`), `Year to<br>${shortDate(years.length * 4 - 1)}`,
  ]
  const [now, , yearAgo] = periods
  const [ratiosNow, , ratiosYearAgo] = ratiosShown
  const growth = (now.dollarRevenue / yearAgo.dollarRevenue - 1) * 100
  const notes = [
    'These results are unaudited. Figures for people leaving and return on equity in single quarters are shown at a yearly rate.',
    `Clients pay mostly in dollars, so a weaker rupee lifts revenue in rupees. In dollars, revenue ${growth < 0 ? 'fell' : 'rose'} ${one(Math.abs(growth))} from a year earlier.`,
    `At ${quarterEnd(index)}, work that was done but not yet billed was worth ${days(ratiosNow.unbilledDays)} of revenue (${days(ratiosYearAgo.unbilledDays)} a year earlier). Bills that clients had not paid yet were worth ${days(ratiosNow.billDays)} (${days(ratiosYearAgo.billDays)}).`,
  ]
  for (const i of shown) {
    const when = `In the quarter to ${quarterEnd(i)},`
    const { oneOff, cancelled } = quarters[i]
    if (oneOff) notes.push(`${when} the company made a one-time profit of ₹${crore(oneOff)} crore from selling an office building.`)
    if (cancelled) notes.push(`${when} the company’s biggest client cut back, and dropped $${whole(cancelled)} million of agreed work.`)
    notes.push(...writeOffNote(company.writeOffs[i], when))
  }
  return [page({ name: company.name, look }, 'Quarterly results', 'Page 1 of 1', `<div class="one-page">
    <h1>Results for the quarter to ${quarterEnd(index)}</h1>
    <p class="unit">${ORDER[index % 4]} quarter of financial year ${yearName(Math.floor(index / 4))} (${quarterName(index).replace('-', ' ')})</p>
    <div style="height: 4mm"></div>
    ${table(head, periods, withoutEmpty(incomeRows, periods), 'tight')}
    <div style="height: 3mm"></div>
    ${table(['The work, in millions of dollars', '', '', '', ''], periods, [
      { format: whole, rows: [
        ['Revenue', (p) => p.dollarRevenue], ['New deals won', (p) => p.newDeals],
        ['Order book (agreed work still to be done)', (p) => p.orderBook], ['People at the end of the period', (p) => p.people]] },
    ], 'tight')}
    <div style="height: 3mm"></div>
    ${table(['Key figures', '', '', '', ''], ratiosShown, [
      { rows: [['Earnings per share (₹)', (r) => r.eps]], format: rupees },
      { format: one, rows: [
        ['Operating margin', (r) => r.margin],
        ['Return on equity (ROE)', (r) => r.returnOnEquity],
        ['People leaving (attrition)', (r) => r.leaving],
        ['People busy with client work (utilisation)', (r) => r.busy],
        ['Biggest client, as a share of revenue', (r) => r.biggestClient],
      ] },
      { format: times, rows: [['Order book, in years of work', (r) => r.orderYears]] },
    ], 'tight')}
    <ol class="notes">${notes.map((note) => `<li>${note}</li>`).join('')}</ol></div>`)]
}

// ---------- Annual report ----------

// The year is counted from 0. It needs two earlier years, to show three side by side.
export function itAnnualReport(report: ItReport, yearIndex: number): string[] {
  const { company, look } = report
  const { name, shares, dividends, owners } = company
  const oldestFirst = [yearIndex - 2, yearIndex - 1, yearIndex]
  const allYears = getItYears(company)
  const views: ItYearView[] = oldestFirst.map((y) => ({
    year: allYears[y],
    ratios: { ...itRatios(allYears[y], allYears[y].before, shares, 1), dividend: dividends[y + 1] },
  }))
  const years = views.map((view) => view.year)
  const yearRatios = views.map((view) => view.ratios)
  const newestFirst = [...years].reverse()
  const ratiosNewestFirst = [...yearRatios].reverse()
  const lastQuarter = yearIndex * 4 + 3

  const yearHead = (unit: string) => [unit, ...[...oldestFirst].reverse().map(yearName)]
  const atHead = (unit: string) => [unit, ...[...oldestFirst].reverse().map((y) => shortDate(y * 4 + 3))]
  const barNames = oldestFirst.map(shortYear)

  const glance = `<h1>Three years at a glance</h1>
    <div class="charts">
      ${chart('Revenue', '₹ crore', barNames, years.map((y) => y.revenue), crore)}
      ${chart('Net profit', '₹ crore', barNames, years.map((y) => y.profit), crore)}
      ${chart('Earnings per share', '₹', barNames, yearRatios.map((r) => r.eps), rupees)}
      ${chart('Dividend per share', '₹', barNames, yearRatios.map((r) => r.dividend), rupees)}
    </div>
    <div style="height: 4mm"></div>
    ${table(yearHead('Key figures'), ratiosNewestFirst, [
      { title: 'Per share (₹)', format: rupees, rows: [
        ['Earnings per share (EPS)', (r) => r.eps], ['Book value', (r) => r.bookValue], ['Dividend', (r) => r.dividend]] },
      { title: 'Earning power', format: one, rows: [
        ['Operating margin', (r) => r.margin], ['Net profit as a share of revenue', (r) => r.netMargin],
        ['Return on equity (ROE)', (r) => r.returnOnEquity], ['Staff costs as a share of revenue', (r) => r.staffCost]] },
      { title: 'Work', format: times, rows: [
        ['New deals won, for every $1 of work done', (r) => r.dealsWon], ['Order book, in years of work', (r) => r.orderYears]] },
      { title: 'Getting paid', format: days, rows: [
        ['Bills that clients haven’t paid yet', (r) => r.billDays], ['Work done but not yet billed', (r) => r.unbilledDays]] },
    ], 'tight')}`

  const profitAndLoss = `<h1>Profit and loss</h1><p class="unit">For the year to 31 March</p><div style="height: 5mm"></div>
    ${table(yearHead('₹ crore'), newestFirst, withoutEmpty(incomeRows, newestFirst))}`

  const balance = `<h1>Balance sheet</h1><p class="unit">What the company owes, and what it owns</p><div style="height: 5mm"></div>
    ${table(atHead('₹ crore'), newestFirst, [
      { title: 'Where the money came from', rows: [
        ['Share capital', (y) => y.sheet.shareCapital], ['Reserves (profits kept over the years)', (y) => y.sheet.reserves],
        ['Owed to staff and suppliers', (y) => y.sheet.owedToOthers], ['Paid by clients in advance', (y) => y.sheet.paidInAdvance],
        ['Other liabilities', (y) => y.sheet.otherLiabilities], ['Total', (y) => y.sheet.total, 'total']] },
      { title: 'Where the money is now', rows: [
        ['Cash in the bank', (y) => y.sheet.cash], ['Investments', (y) => y.sheet.investments],
        ['Bills that clients haven’t paid yet', (y) => y.sheet.billed], ['Work done but not yet billed', (y) => y.sheet.unbilled],
        ['Offices and equipment', (y) => y.sheet.fixed], ['Other assets', (y) => y.sheet.otherAssets],
        ['Total', (y) => y.sheet.total, 'total']] },
    ])}
    <ol class="notes"><li>Share capital is ${shares} crore shares of ₹1 each.</li><li>The company has no bank loans.</li></ol>`

  const operating = ({ cash, oneOff }: ItYear) =>
    cash.beforeTax + cash.depreciation + cash.unpaidCharge - oneOff + cash.owedByClients + cash.otherChanges + cash.taxPaid
  const cashFlow = `<h1>Cash flow</h1><p class="unit">For the year to 31 March. Money going out is in brackets.</p><div style="height: 5mm"></div>
    ${table(yearHead('₹ crore'), newestFirst, withoutEmpty<ItYear>([
      { title: 'From everyday work', rows: [
        ['Profit before tax', (y) => y.cash.beforeTax], ['Add back: depreciation', (y) => y.cash.depreciation],
        ['Add back: set aside for unpaid work', (y) => y.cash.unpaidCharge], ['Less: profit from selling an office, shown below', (y) => -y.oneOff],
        ['Change in what clients owe', (y) => y.cash.owedByClients], ['Other changes', (y) => y.cash.otherChanges],
        ['Tax paid', (y) => y.cash.taxPaid], ['Cash from everyday work', operating, 'total']] },
      { title: 'From investing', rows: [
        ['Offices and equipment bought', (y) => y.cash.bought], ['Office building sold', (y) => y.oneOff],
        ['Investments bought or sold', (y) => y.cash.moreInvestments]] },
      { title: 'From shareholders', rows: [['Dividend paid', (y) => y.cash.dividendPaid]] },
      { title: 'Cash held', rows: [
        ['Change in the year', (y) => y.cashEnd - y.cashStart], ['At the start of the year', (y) => y.cashStart],
        ['At the end of the year', (y) => y.cashEnd, 'total']] },
    ], newestFirst))}`

  // Revenue split by percentages. The last line takes whatever is left, so the column adds up.
  const splitRows = (parts: Record<string, number>): Row<ItYear>[] => {
    const names = Object.keys(parts)
    const amount = (y: ItYear, part: string) => Math.round((y.revenue * parts[part]) / 100)
    const others = names.slice(0, -1)
    return [
      ...others.map((part): Row<ItYear> => [part, (y) => amount(y, part)]),
      [names.at(-1)!, (y) => y.revenue - others.reduce((total, part) => total + amount(y, part), 0)],
    ]
  }
  const closer = `<h1>Clients, deals and people</h1><div style="height: 4mm"></div>
    <div class="same-columns">
    ${table(yearHead('Revenue, ₹ crore'), newestFirst, [
      { title: 'What our clients do', rows: splitRows(company.industries) },
      { title: 'Where they are', rows: splitRows(company.regions) },
      { title: 'How much comes from a few clients', rows: [
        ['Our biggest client', (y) => y.biggestClient], ['Our ten biggest clients', (y) => y.topTen]] },
    ], 'tight')}
    <div style="height: 3mm"></div>
    ${table(yearHead('The order book, in millions of dollars'), newestFirst, withoutEmpty<ItYear>([
      { format: (value) => inBrackets(value), rows: [
        ['At the start of the year', (y) => y.before.orderBook], ['New deals won', (y) => y.newDeals],
        ['Work done', (y) => -y.dollarRevenue], ['Dropped by clients', (y) => -y.cancelled],
        ['At the end of the year', (y) => y.orderBook, 'total']] },
    ], newestFirst), 'tight')}
    <div style="height: 3mm"></div>
    ${table(yearHead('People'), newestFirst, [
      { format: (value) => inBrackets(value), rows: [
        ['At the start of the year', (y) => y.before.people], ['Joined', (y) => y.joined], ['Left', (y) => -y.left],
        ['At the end of the year', (y) => y.people, 'total']] },
    ], 'tight')}</div>
    <h2>The last eight quarters</h2>
    ${eightQuarters(company, lastQuarter)}`

  const notes = ['Work counts as revenue when it is done, even if the client hasn’t been billed yet.']
  for (const { index, when } of quartersOfYear(yearIndex)) {
    const { oneOff, cancelled } = company.quarters[index]
    if (oneOff) notes.push(`${when} the company sold an office building and made a profit of ₹${crore(oneOff)} crore. It will not be repeated.`)
    if (cancelled) notes.push(`${when} our biggest client cut back, and dropped $${whole(cancelled)} million of agreed work.`)
  }
  const writeOffs = company.writeOffs.slice(yearIndex * 4, yearIndex * 4 + 4).reduce((total, amount) => total + amount, 0)
  notes.push(...writeOffNote(writeOffs, 'During the year,'))
  notes.push(dividendNote(dividends[yearIndex + 1], yearIndex))

  return buildAnnualReport({ name, look }, yearIndex, {
    words: report.words(views),
    accounts: [['Three years at a glance', glance], ['Profit and loss', profitAndLoss], ['Balance sheet', balance],
      ['Cash flow', cashFlow], ['Clients, deals and people', closer]],
    owners: [...oldestFirst].reverse().map((y) => owners[y * 4 + 3]),
    notes,
  })
}

const inBrackets = (value: number) => (value < 0 ? `(${whole(-value)})` : whole(value))

function eightQuarters(company: ItCompany, lastQuarter: number) {
  const shown = Array.from({ length: 8 }, (_, i) => lastQuarter - i)
  const periods = shown.map((i) => ({ ...company.quarters[i], ratios: quarterRatios(company, i) }))
  const head = ['', ...shown.map((i) => quarterName(i).replace('-', '<br>'))]
  return table(head, periods, [
    { rows: [['Revenue (₹ crore)', (p) => p.revenue], ['Net profit (₹ crore)', (p) => p.profit],
      ['New deals ($ million)', (p) => p.newDeals]] },
    { format: one, rows: [['Operating margin', (p) => p.ratios.margin], ['People leaving', (p) => p.ratios.leaving]] },
    { format: (value) => value.toFixed(0), rows: [['Days of work not billed', (p) => p.ratios.unbilledDays]] },
  ], 'tight')
}
