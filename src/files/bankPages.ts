// Builds a bank's files as web pages: a one-page quarterly result and an annual report.
// It only turns numbers into pages. tools/makePdf.ts prints them to PDF.

import { getYears, ratios, type Accounts, type Quarter, type Year } from '../engine/bankAccounts.ts'
import type { Owners } from '../engine/bank.ts'

// Everything needed to write a bank's files.
export interface Report {
  accounts: Accounts
  look: Look
  loanMix: Record<string, number> // how loans other than personal loans and cards are split, in percent
  words: (years: YearView[]) => Words // the written parts of the annual report
  // Details the two hand-made sample banks don't have. One entry for each quarter.
  details?: { lateLoans: number[]; bigFailures: number[]; owners: Owners[] }
}

export interface Look {
  colour: string
  tint: string
  mark: string // the inside of a 20 x 20 drawing
}

export interface Words {
  motto: string
  letterTitle: string
  letter: string[]
  risks: [title: string, text: string][]
}

// One year's accounts with its ratios. Annual reports always show three.
export interface YearView {
  year: Year
  ratios: ReturnType<typeof ratios> & { dividend: number }
}

// ---------- Small helpers ----------

// Accounts show negative amounts in brackets.
const inBrackets = (value: number, text: string) => (value < 0 ? `(${text})` : text)
export const crore = (value: number) => (value === 0 ? '–' : inBrackets(value, Math.abs(value).toLocaleString('en-IN')))
export const rupees = (value: number) => value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const percent = (digits: number) => (value: number) => `${value.toFixed(digits)}%`

type Row<T> = [label: string, value: (period: T) => number, kind?: 'total']
type Group<T> = { title?: string; rows: Row<T>[]; format?: (value: number) => string }

// A table with one row per line of the accounts and one column per period.
function table<T>(head: string[], periods: T[], groups: Group<T>[], style = '') {
  const cells = (tag: string, values: string[]) =>
    values.map((value, i) => `<${tag}${i === 1 ? ' class="now"' : ''}>${value}</${tag}>`).join('')
  const body = groups.map(({ title, rows, format = crore }) => {
    const heading = title ? `<tr class="group"><td colspan="${head.length}">${title}</td></tr>` : ''
    return heading + rows.map(([label, value, kind]) =>
      `<tr class="${kind ?? ''}">${cells('td', [label, ...periods.map((period) => format(value(period)))])}</tr>`).join('')
  })
  return `<table class="${style}"><thead><tr>${cells('th', head)}</tr></thead><tbody>${body.join('')}</tbody></table>`
}

const mark = (look: Look) => `<svg class="mark" viewBox="0 0 20 20">${look.mark}</svg>`

function page({ accounts, look }: Report, title: string, number: string, content: string) {
  return `<section class="page">
    <header class="top"><span class="name">${mark(look)}${accounts.name}</span><span>${title}</span></header>
    ${content}
    <footer class="bottom"><span>Simulated company. All figures are invented, for learning only.</span><span>${number}</span></footer>
  </section>`
}

// ---------- Dates ----------

// Quarter 0 is the first quarter of financial year 2023–24, which starts in April 2023.
const FIRST_YEAR = 2023
const QUARTER_ENDS = ['30 June', '30 September', '31 December', '31 March']
const ORDER = ['First', 'Second', 'Third', 'Last']

const calendarYear = (index: number) => FIRST_YEAR + Math.floor(index / 4) + (index % 4 === 3 ? 1 : 0)
const quarterEnd = (index: number) => `${QUARTER_ENDS[index % 4]} ${calendarYear(index)}`
const shortDate = (index: number) => quarterEnd(index).replace(/([A-Z][a-z]{2})[a-z]*/, '$1')
const yearName = (year: number) => `${FIRST_YEAR + year}–${(FIRST_YEAR + year + 1) % 100}`
const shortYear = (year: number) => `FY${(FIRST_YEAR + year + 1) % 100}`
export const quarterName = (index: number) => `Q${(index % 4) + 1}-${shortYear(Math.floor(index / 4))}`
export const annualName = shortYear

// The finished page. The caller passes the fonts and styles, so this file works anywhere.
export const webPage = (title: string, look: Look, css: string, pages: string[]) => `<!doctype html><html lang="en-IN">
<head><meta charset="utf-8"><title>${title}</title>
<style>${css}</style></head>
<body style="--brand: ${look.colour}; --tint: ${look.tint}">${pages.join('')}</body></html>`

// ---------- Rows used in both files ----------

const incomeRows: Group<Quarter>[] = [
  { title: 'Income', rows: [
    ['Interest on loans', (p) => p.interestLoans],
    ['Interest on bonds and other investments', (p) => p.interestBonds],
    ['Other interest', (p) => p.interestOther],
    ['Interest earned', (p) => p.interestEarned, 'total'],
    ['Fees and commission', (p) => p.fees],
    ['Profit on trading investments', (p) => p.trading],
    ['Profit from selling a stake in the insurance business', (p) => p.oneOff],
    ['Other income', (p) => p.otherIncome, 'total'],
  ] },
  { title: 'Costs', rows: [
    ['Interest paid on deposits', (p) => p.interestDeposits],
    ['Interest paid on borrowings', (p) => p.interestBorrowings],
    ['Interest paid', (p) => p.interestPaid, 'total'],
    ['Staff', (p) => p.staff],
    ['Branches, technology and other running costs', (p) => p.otherCosts],
    ['Wear and tear on equipment (depreciation)', (p) => p.depreciation],
    ['Running costs', (p) => p.costs, 'total'],
  ] },
  { title: 'Profit', rows: [
    ['Net interest income (interest earned less interest paid)', (p) => p.netInterest],
    ['Operating profit before provisions', (p) => p.beforeProvisions],
    ['Set aside for bad loans and other provisions', (p) => p.provisions],
    ['Profit before tax', (p) => p.beforeTax],
    ['Tax', (p) => p.tax],
    ['Net profit', (p) => p.profit, 'total'],
  ] },
]

// Leaves out a line when it is zero in every column, such as the stake sale for HDBC.
const withoutEmpty = <T>(groups: Group<T>[], periods: T[]) =>
  groups.map((group) => ({ ...group, rows: group.rows.filter(([, value]) => periods.some((p) => value(p) !== 0)) }))

type Ratios = ReturnType<typeof ratios>

// Ratios for a single quarter, at a yearly rate.
const quarterRatios = ({ quarters, opening, shares }: Accounts, index: number) =>
  ratios(quarters[index], quarters[index - 1] ?? opening, shares, 4)

// ---------- Quarterly result: one page ----------

// It needs at least a year of history behind it, to compare with.
export function quarterlyResult(report: Report, index: number): string[] {
  const { accounts, details } = report
  const { quarters, shares } = accounts
  const years = getYears({ ...accounts, quarters: quarters.slice(0, index + 1) })
  const lastYear = years.at(-1)!
  const shown = [index, index - 1, index - 4]
  const periods: Quarter[] = [...shown.map((i) => quarters[i]), lastYear]
  const keyRatios: Ratios[] = [
    ...shown.map((i) => quarterRatios(accounts, i)), ratios(lastYear, lastYear.before, shares, 1),
  ]
  const head = [
    '₹ crore', ...shown.map((i) => `Quarter to<br>${shortDate(i)}`), `Year to<br>${shortDate(years.length * 4 - 1)}`,
  ]
  const [now, , yearAgo] = periods
  const notes = [
    'These results are unaudited. The return and margin figures for single quarters are shown at a yearly rate.',
    `At ${quarterEnd(index)}, loans were ₹${crore(now.grossLoans)} crore (₹${crore(yearAgo.grossLoans)} crore a year earlier) and deposits were ₹${crore(now.sheet.deposits)} crore (₹${crore(yearAgo.sheet.deposits)} crore).`,
    `Loans of ₹${crore(now.badWrittenOff)} crore were written off in the quarter (₹${crore(yearAgo.badWrittenOff)} crore in the same quarter last year). Loans written off are no longer counted as bad loans.`,
  ]
  if (details) {
    notes.push(`Loans with late payments that are not yet counted as bad were ₹${crore(details.lateLoans[index])} crore (₹${crore(details.lateLoans[index - 4])} crore a year earlier).`)
  }
  for (const i of shown) {
    if (quarters[i].oneOff) notes.push(`The quarter to ${quarterEnd(i)} includes a one-time profit of ₹${crore(quarters[i].oneOff)} crore from selling a stake in the insurance business.`)
    if (details?.bigFailures[i]) notes.push(`One large company borrower failed in the quarter to ${quarterEnd(i)}, adding ₹${crore(details.bigFailures[i])} crore to bad loans.`)
  }
  return [page(report, 'Quarterly results', 'Page 1 of 1', `<div class="one-page">
    <h1>Results for the quarter to ${quarterEnd(index)}</h1>
    <p class="unit">${ORDER[index % 4]} quarter of financial year ${yearName(Math.floor(index / 4))} (${quarterName(index).replace('-', ' ')})</p>
    <div style="height: 4mm"></div>
    ${table(head, periods, withoutEmpty(incomeRows, periods), 'tight')}
    <div style="height: 3mm"></div>
    ${table(['Key figures', '', '', '', ''], keyRatios, [
      { rows: [['Earnings per share (₹)', (r) => r.eps]], format: rupees },
      { format: percent(2), rows: [
        ['Lending margin (NIM)', (r) => r.margin],
        ['Bad loans, as a share of loans (gross NPA)', (r) => r.badLoans],
        ['Bad loans not yet covered (net NPA)', (r) => r.netBadLoans],
      ] },
      { format: percent(1), rows: [
        ['Share of bad loans already covered (PCR)', (r) => r.cover],
        ['Low-cost deposits (CASA)', (r) => r.lowCost],
        ['Return on equity (ROE)', (r) => r.returnOnEquity],
        ['Core capital (CET1)', (r) => r.coreCapital],
      ] },
    ], 'tight')}
    <ol class="notes">${notes.map((note) => `<li>${note}</li>`).join('')}</ol></div>`)]
}

// ---------- Annual report ----------

function chart(title: string, unit: string, years: string[], values: number[], format: (value: number) => string) {
  const largest = Math.max(...values)
  const bars = values.map((v) => `<div class="bar">${format(v)}<i style="height: ${((v / largest) * 25).toFixed(2)}mm"></i></div>`)
  return `<div class="chart"><b>${title}</b><span>${unit}</span><div class="bars">${bars.join('')}</div>
    <div class="years">${years.map((year) => `<span>${year}</span>`).join('')}</div></div>`
}

// The year is counted from 0. It needs two earlier years, to show three side by side.
export function annualReport(report: Report, yearIndex: number): string[] {
  const { accounts, look, loanMix, details } = report
  const { name, shares, dividends } = accounts
  const oldestFirst = [yearIndex - 2, yearIndex - 1, yearIndex]
  const allYears = getYears(accounts)
  const views: YearView[] = oldestFirst.map((y) => ({
    year: allYears[y],
    ratios: { ...ratios(allYears[y], allYears[y].before, shares, 1), dividend: dividends[y + 1] },
  }))
  const years = views.map((view) => view.year)
  const yearRatios = views.map((view) => view.ratios)
  const newestFirst = [...years].reverse()
  const words = report.words(views)
  const lastQuarter = yearIndex * 4 + 3
  const title = `Annual report ${yearName(yearIndex)}`

  const one = percent(1)
  const two = percent(2)
  const yearHead = (unit: string) => [unit, ...[...oldestFirst].reverse().map(yearName)]
  const atHead = (unit: string) => [unit, ...[...oldestFirst].reverse().map((y) => shortDate(y * 4 + 3))]
  const barNames = oldestFirst.map(shortYear)
  // Looks up a detail at the end of a year. Returns nothing for the sample banks.
  const atYearEnd = <T>(values: T[], year: Year) => values[years.indexOf(year) * 4 + (yearIndex - 2) * 4 + 3]

  const letter = `<h1 style="max-width: 140mm">${words.letterTitle}</h1>
    <div class="letter">${words.letter.map((p) => `<p>${p}</p>`).join('')}
    <p class="sign">Managing Director and Chief Executive<br>${name}</p></div>`

  const glance = `<h1>Three years at a glance</h1>
    <div class="charts">
      ${chart('Loans', '₹ lakh crore, at 31 March', barNames, years.map((y) => y.grossLoans / 100000), (v) => v.toFixed(2))}
      ${chart('Net profit', '₹ crore', barNames, years.map((y) => y.profit), crore)}
      ${chart('Earnings per share', '₹', barNames, yearRatios.map((r) => r.eps), rupees)}
      ${chart('Dividend per share', '₹', barNames, yearRatios.map((r) => r.dividend), rupees)}
    </div>
    <div style="height: 4mm"></div>
    ${table(yearHead('Key figures'), [...yearRatios].reverse(), [
      { title: 'Per share (₹)', format: rupees, rows: [
        ['Earnings per share (EPS)', (r) => r.eps], ['Book value', (r) => r.bookValue], ['Dividend', (r) => r.dividend]] },
      { title: 'Earning power', format: two, rows: [
        ['Lending margin (NIM)', (r) => r.margin], ['Return on assets (ROA)', (r) => r.returnOnAssets],
        ['Return on equity (ROE)', (r) => r.returnOnEquity], ['Running costs as a share of income', (r) => r.costToIncome]] },
      { title: 'Loan quality', format: two, rows: [
        ['Bad loans, as a share of loans (gross NPA)', (r) => r.badLoans], ['Bad loans not yet covered (net NPA)', (r) => r.netBadLoans],
        ['Share of bad loans already covered (PCR)', (r) => r.cover], ['Loans that turned bad in the year (slippage)', (r) => r.newBadLoans]] },
      { title: 'Funding and strength', format: one, rows: [
        ['Low-cost deposits (CASA)', (r) => r.lowCost], ['Loans as a share of deposits', (r) => r.loansToDeposits],
        ['Core capital (CET1)', (r) => r.coreCapital], ['Total capital', (r) => r.totalCapital]] },
    ], 'tight')}`

  const profitAndLoss = `<h1>Profit and loss</h1><p class="unit">For the year to 31 March</p><div style="height: 5mm"></div>
    ${table(yearHead('₹ crore'), newestFirst, withoutEmpty(incomeRows, newestFirst))}`

  const balance = `<h1>Balance sheet</h1><p class="unit">What the bank owes, and what it owns</p><div style="height: 5mm"></div>
    ${table(atHead('₹ crore'), newestFirst, [
      { title: 'Where the money came from', rows: [
        ['Share capital', (y) => y.sheet.shareCapital], ['Reserves (profits kept over the years)', (y) => y.sheet.reserves],
        ['Current account deposits', (y) => y.sheet.current], ['Savings account deposits', (y) => y.sheet.savings],
        ['Fixed deposits', (y) => y.sheet.term], ['Borrowings', (y) => y.sheet.borrowings],
        ['Other liabilities and provisions', (y) => y.sheet.otherLiabilities], ['Total', (y) => y.sheet.total, 'total']] },
      { title: 'Where the money is now', rows: [
        ['Cash and balance with the Reserve Bank', (y) => y.sheet.cashWithRbi], ['Balance with other banks', (y) => y.sheet.withBanks],
        ['Government bonds and other investments', (y) => y.sheet.investments], ['Loans, less money set aside for bad loans', (y) => y.sheet.loans],
        ['Buildings and equipment', (y) => y.sheet.fixed], ['Other assets', (y) => y.sheet.otherAssets], ['Total', (y) => y.sheet.total, 'total']] },
    ])}
    <ol class="notes"><li>Share capital is ${shares} crore shares of ₹1 each.</li></ol>`

  const operating = (y: Year) => y.cash.beforeTax + y.cash.depreciation + y.cash.provisions - y.oneOff + y.cash.moreLoans
    + y.cash.moreInvestments + y.cash.moreDeposits + y.cash.otherChanges + y.cash.taxPaid
  const cashFlow = `<h1>Cash flow</h1><p class="unit">For the year to 31 March. Money going out is in brackets.</p><div style="height: 5mm"></div>
    ${table(yearHead('₹ crore'), newestFirst, withoutEmpty<Year>([
      { title: 'From everyday banking', rows: [
        ['Profit before tax', (y) => y.cash.beforeTax], ['Add back: depreciation', (y) => y.cash.depreciation],
        ['Add back: provisions', (y) => y.cash.provisions], ['Less: profit from selling a stake, shown below', (y) => -y.oneOff],
        ['New deposits', (y) => y.cash.moreDeposits], ['New loans', (y) => y.cash.moreLoans],
        ['Investments bought', (y) => y.cash.moreInvestments], ['Other changes', (y) => y.cash.otherChanges],
        ['Tax paid', (y) => y.cash.taxPaid], ['Cash from everyday banking', operating, 'total']] },
      { title: 'From investing in the business', rows: [
        ['Buildings and equipment bought', (y) => y.cash.bought], ['Stake in the insurance business sold', (y) => y.oneOff]] },
      { title: 'From lenders and shareholders', rows: [
        ['New borrowings', (y) => y.cash.moreBorrowings], ['Dividend paid', (y) => y.cash.dividendPaid]] },
      { title: 'Cash held', rows: [
        ['Change in the year', (y) => y.cashEnd - y.cashStart], ['At the start of the year', (y) => y.cashStart],
        ['At the end of the year', (y) => y.cashEnd, 'total']] },
    ], newestFirst))}`

  // Loans by type. Companies take whatever is left after rounding, so the column adds up.
  const kinds = Object.keys(loanMix)
  const loansOf = (y: Year, kind: string) => {
    const others = y.grossLoans - y.unsecured
    const part = (name: string) => Math.round((others * loanMix[name]) / 100)
    if (kind !== kinds.at(-1)) return part(kind)
    return others - kinds.slice(0, -1).reduce((total, name) => total + part(name), 0)
  }
  const loans = `<h1>A closer look at the loans</h1><div style="height: 5mm"></div>
    ${table(atHead('₹ crore'), newestFirst, [
      { title: 'Who we lend to', rows: [
        ...kinds.map((kind): Row<Year> => [kind, (y) => loansOf(y, kind)]),
        ['Personal loans and credit cards', (y) => y.unsecured], ['All loans', (y) => y.grossLoans, 'total']] },
      { title: 'How bad loans changed in the year', rows: [
        ['At the start of the year', (y) => y.before.badLoans], ['Loans that turned bad', (y) => y.badNew],
        ['Paid back or back on track', (y) => -y.badRecovered], ['Written off as lost', (y) => -y.badWrittenOff],
        ['At the end of the year', (y) => y.badLoans, 'total'], ['Money already set aside for them', (y) => y.setAside],
        ...(details ? [['Late with payments, but not yet counted as bad', (y: Year) => atYearEnd(details.lateLoans, y)] satisfies Row<Year>] : [])] },
    ], 'tight')}
    <h2>The last eight quarters</h2>
    ${eightQuarters(report, lastQuarter)}`

  const notes = ['Loans written off are no longer counted as bad loans, though the bank still tries to recover them.']
  for (let i = lastQuarter - 3; i <= lastQuarter; i++) {
    const when = `In the ${ORDER[i % 4].toLowerCase()} quarter of the year,`
    const { oneOff } = accounts.quarters[i]
    const failure = details?.bigFailures[i]
    if (oneOff) notes.push(`${when} the bank sold a stake in its insurance business for ₹${crore(oneOff)} crore. The stake had no value left in the accounts, so the whole amount was profit. It will not be repeated.`)
    if (failure) notes.push(`${when} one large company borrower failed. This added ₹${crore(failure)} crore to bad loans.`)
  }
  const dividend = dividends[yearIndex + 1]
  notes.push(dividend > 0
    ? `The dividend of ₹${rupees(dividend)} a share for ${yearName(yearIndex)} will be paid in ${yearName(yearIndex + 1)}, so it is not in this year’s cash flow.`
    : `No dividend will be paid for ${yearName(yearIndex)}.`)

  const ownersTable = details ? `<h2>Who owns the bank</h2>
    ${table(atHead('Share of the bank'), newestFirst.map((year) => atYearEnd(details.owners, year)), [
      { format: one, rows: [
        ['Promoters (the founding group)', (o) => o.promoters], ['Foreign investors', (o) => o.foreign],
        ['Indian mutual funds and insurers', (o) => o.indianFunds], ['The public and others', (o) => o.public]] },
    ], 'tight')}` : ''
  const risks = `<h1>Risks and notes</h1><h2>What could go wrong</h2>
    <div class="risks">${words.risks.map(([risk, text]) => `<p style="margin: 0"><b>${risk}</b> ${text}</p>`).join('')}</div>
    ${ownersTable}
    <h2>Notes to the accounts</h2>
    <ol class="notes" style="font-size: 9.2pt; margin-top: 0">${notes.map((note) => `<li>${note}</li>`).join('')}</ol>
    <h2>About this report</h2>
    <p>${name} is a simulated company made for a learning project. It is not a real bank, and it is not connected to any real bank with a similar name. Every figure in this report was generated by a computer model, and no auditor has checked it. Please don’t use it to make real investment decisions.</p>`

  const pages: [string, string][] = [['Letter to shareholders', letter], ['Three years at a glance', glance],
    ['Profit and loss', profitAndLoss], ['Balance sheet', balance], ['Cash flow', cashFlow], ['Loans', loans], ['Risks and notes', risks]]
  const cover = `<section class="page cover">${mark(look)}<h1>${name}</h1>
    <p class="lead">${title}</p><p class="lead" style="font-size: 13pt; margin-top: 2mm">${words.motto}</p>
    <p class="simulated">Simulated company. All figures are invented, for learning only.</p></section>`
  return [cover, ...pages.map(([heading, content], i) =>
    page(report, title, `${heading} · Page ${i + 2} of ${pages.length + 1}`, content))]
}

function eightQuarters({ accounts, details }: Report, lastQuarter: number) {
  const shown = Array.from({ length: 8 }, (_, i) => lastQuarter - i)
  const periods = shown.map((i) => ({
    ...accounts.quarters[i],
    ratios: quarterRatios(accounts, i),
    late: details ? (details.lateLoans[i] / accounts.quarters[i].grossLoans) * 100 : 0,
  }))
  type Shown = (typeof periods)[number]
  const head = ['₹ crore', ...shown.map((i) => quarterName(i).replace('-', '<br>'))]
  const late: Row<Shown>[] = details ? [['Late, not yet bad', (p) => p.late]] : []
  return table(head, periods, [
    { rows: [['Net interest income', (p) => p.netInterest], ['Other income', (p) => p.otherIncome],
      ['Provisions', (p) => p.provisions], ['Net profit', (p) => p.profit, 'total']] },
    { format: percent(2), rows: [['Gross NPA', (p) => p.ratios.badLoans], ...late] },
    { format: percent(1), rows: [['Covered (PCR)', (p) => p.ratios.cover], ['Low-cost deposits', (p) => p.ratios.lowCost]] },
  ], 'tight')
}
