// Builds the files of a company that owns a lot of equipment: a one-page quarterly result
// and an annual report. These pages are the same for every such company. What is special
// about each kind of business, such as its oil wells or its shops, comes from "Business".

import {
  getIndustryYears, industryRatios, type IndustryAccounts, type IndustryQuarter, type IndustryYear, type Lines,
} from '../engine/industryAccounts.ts'
import type { Owners } from '../engine/owners.ts'
import {
  buildAnnualReport, chart, crore, dividendNote, ORDER, page, percent, quarterEnd, quarterName, quartersOfYear, rupees,
  shortDate, shortYear, table, withoutEmpty, yearName, type Group, type Look, type Row, type Words,
} from './pages.ts'

export const one = percent(1)
export const whole = (value: number) => value.toLocaleString('en-IN', { maximumFractionDigits: 0 })
export const decimal = (digits: number) => (value: number) =>
  value.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })
export const inBrackets = (value: number) => (value < 0 ? `(${whole(-value)})` : whole(value))

// Such as "4.2% more than last year".
export const moreOrLess = (change: number, than = 'last year') =>
  Math.abs(change) < 0.3 ? `about the same as ${than}` : `${one(Math.abs(change))} ${change < 0 ? 'less' : 'more'} than ${than}`

// One year's accounts with its ratios. Annual reports always show three.
export interface YearView {
  year: IndustryYear
  ratios: ReturnType<typeof industryRatios> & { dividend: number }
}

type IndustryCompany = IndustryAccounts & { owners: Owners[]; writeOffs: number[] }

// "Work" is what the business did in a quarter or a year, such as how much oil it pumped.
export interface Business<Work> {
  labels: { lost: string; oneOff: string; plant: string; stock: string; promoters: string }
  quarters: Work[] // the work of each quarter
  years: Work[]
  workTitle: string
  work: Group<Work>[] // the table in the quarterly result
  closerTitle: string
  closer: (newestFirst: { work: Work; year: IndustryYear }[], head: (unit: string) => string[]) => string // its own page in the annual report
  eightQuarters: Group<{ work: Work; quarter: IndustryQuarter }>[]
  notes: string[] // how this business does its accounts
  writeOff: (amount: string) => string
  news: (index: number) => string[] // what happened in a quarter
}

export interface IndustryReport<Work> {
  company: IndustryCompany
  look: Look
  business: Business<Work>
  words: (years: YearView[]) => Words // the written parts of the annual report
}

// One row for every line of sales or costs.
const lineRows = (pick: (period: IndustryQuarter) => Lines, example: IndustryQuarter): Row<IndustryQuarter>[] =>
  Object.keys(pick(example)).map((name) => [name, (period) => pick(period)[name]])

const incomeRows = <W>({ labels }: Business<W>, example: IndustryQuarter): Group<IndustryQuarter>[] => [
  { title: 'Sales', rows: [...lineRows((p) => p.income, example), ['Revenue', (p) => p.revenue, 'total']] },
  { title: 'Costs', rows: [
    ...lineRows((p) => p.costs, example), [labels.lost, (p) => p.lost],
    ['Wear and tear on equipment (depreciation)', (p) => p.depreciation],
    ['Running costs', (p) => p.revenue - p.operatingProfit, 'total']] },
  { title: 'Profit', rows: [
    ['Operating profit (revenue less running costs)', (p) => p.operatingProfit],
    ['Interest paid on loans', (p) => -p.interest], ['Interest earned on savings', (p) => p.savingsIncome], [labels.oneOff, (p) => p.oneOff],
    ['Profit before tax', (p) => p.beforeTax], ['Tax', (p) => -p.tax], ['Net profit', (p) => p.profit, 'total']] },
]

const addedInterestNote = (amount: number, when: string) =>
  `${when} another ₹${crore(amount)} crore of interest was added to the cost of unfinished projects. It was paid, but it is not in the profit yet.`

// ---------- Quarterly result: one page ----------

// It needs at least a year of history behind it, to compare with.
export function industryQuarterlyResult<W>({ company, look, business }: IndustryReport<W>, index: number): string[] {
  const { quarters, opening, shares, writeOffs } = company
  const years = getIndustryYears({ ...company, quarters: quarters.slice(0, index + 1) })
  const lastYear = years.at(-1)!
  const shown = [index, index - 1, index - 4]
  const periods: IndustryQuarter[] = [...shown.map((i) => quarters[i]), lastYear]
  const ratios = [
    ...shown.map((i) => industryRatios(quarters[i], quarters[i - 1] ?? opening, shares, 4)),
    industryRatios(lastYear, lastYear.before, shares, 1),
  ]
  const head = [
    '₹ crore', ...shown.map((i) => `Quarter to<br>${shortDate(i)}`), `Year to<br>${shortDate(years.length * 4 - 1)}`,
  ]
  const notes = [
    'These results are unaudited. Return on equity in single quarters is shown at a yearly rate.',
    addedInterestNote(quarters[index].interestToProjects, 'During the quarter,'),
  ]
  for (const i of shown) {
    const when = `In the quarter to ${quarterEnd(i)},`
    const { oneOff } = quarters[i]
    if (oneOff) notes.push(`${when} the company made a one-time profit of ₹${crore(oneOff)} crore. It will not be repeated.`)
    if (writeOffs[i]) notes.push(`${when} ${business.writeOff(crore(writeOffs[i]))}`)
    notes.push(...business.news(i).map((text) => `${when} ${text}`))
  }
  return [page({ name: company.name, look }, 'Quarterly results', 'Page 1 of 1', `<div class="one-page">
    <h1>Results for the quarter to ${quarterEnd(index)}</h1>
    <p class="unit">${ORDER[index % 4]} quarter of financial year ${yearName(Math.floor(index / 4))} (${quarterName(index).replace('-', ' ')})</p>
    <div style="height: 3mm"></div>
    ${table(head, periods, withoutEmpty(incomeRows(business, periods[0]), periods), 'tight')}
    <div style="height: 2mm"></div>
    ${table([business.workTitle, '', '', '', ''], [...shown.map((i) => business.quarters[i]), business.years[years.length - 1]], business.work, 'tight')}
    <div style="height: 2mm"></div>
    ${table(['Key figures', '', '', '', ''], ratios, [
      { rows: [['Earnings per share (₹)', (r) => r.eps]], format: rupees },
      { format: one, rows: [
        ['Operating margin', (r) => r.margin], ['Return on equity (ROE)', (r) => r.returnOnEquity],
        ['Loans, as a share of its own money', (r) => r.debtToEquity]] },
    ], 'tight')}
    <ol class="notes">${notes.map((note) => `<li>${note}</li>`).join('')}</ol></div>`)]
}

// ---------- Annual report ----------

// The year is counted from 0. It needs two earlier years, to show three side by side.
export function industryAnnualReport<W>(report: IndustryReport<W>, yearIndex: number): string[] {
  const { company, look, business } = report
  const { name, shares, dividends, owners, quarters, writeOffs } = company
  const { labels } = business
  const oldestFirst = [yearIndex - 2, yearIndex - 1, yearIndex]
  const allYears = getIndustryYears(company)
  const views: YearView[] = oldestFirst.map((y) => ({
    year: allYears[y],
    ratios: { ...industryRatios(allYears[y], allYears[y].before, shares, 1), dividend: dividends[y + 1] },
  }))
  const years = views.map((view) => view.year)
  const ratios = views.map((view) => view.ratios)
  const newestFirst = [...years].reverse()
  const now = newestFirst[0]

  const yearHead = (unit: string) => [unit, ...[...oldestFirst].reverse().map(yearName)]
  const atHead = (unit: string) => [unit, ...[...oldestFirst].reverse().map((y) => shortDate(y * 4 + 3))]
  const barNames = oldestFirst.map(shortYear)

  const glance = `<h1>Three years at a glance</h1>
    <div class="charts">
      ${chart('Revenue', '₹ crore', barNames, years.map((y) => y.revenue), crore)}
      ${chart('Net profit', '₹ crore', barNames, years.map((y) => y.profit), crore)}
      ${chart('Earnings per share', '₹', barNames, ratios.map((r) => r.eps), rupees)}
      ${chart('Dividend per share', '₹', barNames, ratios.map((r) => r.dividend), rupees)}
    </div>
    <div style="height: 4mm"></div>
    ${table(yearHead('Key figures'), [...ratios].reverse(), [
      { title: 'Per share (₹)', format: rupees, rows: [
        ['Earnings per share (EPS)', (r) => r.eps], ['Book value', (r) => r.bookValue], ['Dividend', (r) => r.dividend]] },
      { title: 'Earning power', format: one, rows: [
        ['Operating margin', (r) => r.margin], ['Net profit as a share of revenue', (r) => r.netMargin],
        ['Return on equity (ROE)', (r) => r.returnOnEquity]] },
      { title: 'Loans and building', format: one, rows: [
        ['Loans, as a share of its own money', (r) => r.debtToEquity],
        ['Spent on building, as a share of what it earned', (r) => r.spendingShare]] },
      { format: decimal(1), rows: [
        ['Years of earnings needed to pay back every loan', (r) => r.debtYears],
        ['Times its profit could pay all the interest', (r) => r.interestCover],
        ['Days of sales waiting in stock', (r) => r.stockDays]] },
    ], 'tight')}`

  const profitAndLoss = `<h1>Profit and loss</h1><p class="unit">For the year to 31 March</p><div style="height: 5mm"></div>
    ${table(yearHead('₹ crore'), newestFirst, withoutEmpty(incomeRows(business, now), newestFirst))}`

  const balance = `<h1>Balance sheet</h1><p class="unit">What the company owes, and what it owns</p><div style="height: 5mm"></div>
    ${table(atHead('₹ crore'), newestFirst, [
      { title: 'Where the money came from', rows: [
        ['Share capital', (y) => y.sheet.shareCapital], ['Reserves (profits kept over the years)', (y) => y.sheet.reserves],
        ['Loans', (y) => y.sheet.debt], ['Owed to suppliers', (y) => y.sheet.suppliers],
        ['Other liabilities', (y) => y.sheet.otherLiabilities], ['Total', (y) => y.sheet.total, 'total']] },
      { title: 'Where the money is now', rows: [
        [labels.plant, (y) => y.sheet.plant], ['Projects that aren’t finished yet', (y) => y.sheet.projects],
        [labels.stock, (y) => y.sheet.stock], ['Owed by customers', (y) => y.sheet.customers],
        ['Cash in the bank', (y) => y.sheet.cash], ['Investments', (y) => y.sheet.investments],
        ['Other assets', (y) => y.sheet.otherAssets], ['Total', (y) => y.sheet.total, 'total']] },
    ])}
    <ol class="notes"><li>Share capital is ${whole(shares)} crore shares of ₹${now.sheet.shareCapital / shares} each.</li></ol>`

  const everyday = ({ cash, oneOff }: IndustryYear) =>
    cash.beforeTax + cash.depreciation + cash.lost - oneOff + cash.customers + cash.stock + cash.otherChanges + cash.taxPaid
  const cashFlow = `<h1>Cash flow</h1><p class="unit">For the year to 31 March. Money going out is in brackets.</p><div style="height: 5mm"></div>
    ${table(yearHead('₹ crore'), newestFirst, withoutEmpty<IndustryYear>([
      { title: 'From everyday work', rows: [
        ['Profit before tax', (y) => y.cash.beforeTax], ['Add back: depreciation', (y) => y.cash.depreciation],
        [`Add back: ${labels.lost.charAt(0).toLowerCase()}${labels.lost.slice(1)}`, (y) => y.cash.lost],
        ['Less: one-time profit from a sale, shown below', (y) => -y.oneOff],
        ['Change in what customers owe', (y) => y.cash.customers], ['Change in stock', (y) => y.cash.stock],
        ['Other changes', (y) => y.cash.otherChanges], ['Tax paid', (y) => y.cash.taxPaid],
        ['Cash from everyday work', everyday, 'total']] },
      { title: 'From investing', rows: [
        ['Spent on equipment and projects', (y) => y.cash.spending], ['Received from the sale', (y) => y.oneOff],
        ['Investments bought or sold', (y) => y.cash.moreInvestments]] },
      { title: 'From lenders and shareholders', rows: [
        ['New loans, less loans paid back', (y) => y.cash.borrowed], ['Dividend paid', (y) => y.cash.dividendPaid]] },
      { title: 'Cash held', rows: [
        ['Change in the year', (y) => y.cashEnd - y.cashStart], ['At the start of the year', (y) => y.cashStart],
        ['At the end of the year', (y) => y.cashEnd, 'total']] },
    ], newestFirst))}`

  const lastQuarter = yearIndex * 4 + 3
  const eight = Array.from({ length: 8 }, (_, i) => lastQuarter - i)
  const closer = `<h1>${business.closerTitle}</h1><div style="height: 4mm"></div>
    <div class="same-columns">${business.closer(
      [...oldestFirst].reverse().map((y) => ({ work: business.years[y], year: allYears[y] })), yearHead)}</div>
    <h2>The last eight quarters</h2>
    ${table(['', ...eight.map((i) => quarterName(i).replace('-', '<br>'))],
      eight.map((i) => ({ work: business.quarters[i], quarter: quarters[i] })), business.eightQuarters, 'tight')}`

  const notes = [...business.notes, addedInterestNote(now.interestToProjects, 'During the year,')]
  for (const { index, when } of quartersOfYear(yearIndex)) {
    const { oneOff } = quarters[index]
    if (oneOff) notes.push(`${when} the company made a one-time profit of ₹${crore(oneOff)} crore from a sale. It will not be repeated.`)
    notes.push(...business.news(index).map((text) => `${when} ${text}`))
  }
  const writtenOff = writeOffs.slice(yearIndex * 4, yearIndex * 4 + 4).reduce((total, amount) => total + amount, 0)
  if (writtenOff) notes.push(`During the year, ${business.writeOff(crore(writtenOff))}`)
  notes.push(dividendNote(dividends[yearIndex + 1], yearIndex))

  return buildAnnualReport({ name, look }, yearIndex, {
    words: report.words(views),
    accounts: [['Three years at a glance', glance], ['Profit and loss', profitAndLoss], ['Balance sheet', balance],
      ['Cash flow', cashFlow], [business.closerTitle, closer]],
    owners: [...oldestFirst].reverse().map((y) => owners[y * 4 + 3]),
    promoters: labels.promoters,
    notes,
  })
}
