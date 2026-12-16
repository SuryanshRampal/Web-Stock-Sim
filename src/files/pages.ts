// The parts that every company's files share: tables, dates, charts, and the pages that
// look the same for a bank and an IT company.

import type { Owners } from '../engine/owners.ts'

export interface Look {
  colour: string
  tint: string
  mark: string // the inside of a 20 x 20 drawing
}

// The written parts of an annual report.
export interface Words {
  motto: string
  letterTitle: string
  letter: string[]
  risks: [title: string, text: string][]
}

// Whose file it is.
export interface Paper {
  name: string
  look: Look
}

// ---------- Small helpers ----------

// Accounts show negative amounts in brackets.
const inBrackets = (value: number, text: string) => (value < 0 ? `(${text})` : text)
export const crore = (value: number) => (value === 0 ? '–' : inBrackets(value, Math.abs(value).toLocaleString('en-IN')))
export const rupees = (value: number) => value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const percent = (digits: number) => (value: number) => `${value.toFixed(digits)}%`

export type Row<T> = [label: string, value: (period: T) => number, kind?: 'total']
export type Group<T> = { title?: string; rows: Row<T>[]; format?: (value: number) => string }

// A table with one row per line of the accounts and one column per period.
export function table<T>(head: string[], periods: T[], groups: Group<T>[], style = '') {
  const cells = (tag: string, values: string[]) =>
    values.map((value, i) => `<${tag}${i === 1 ? ' class="now"' : ''}>${value}</${tag}>`).join('')
  const body = groups.map(({ title, rows, format = crore }) => {
    const heading = title ? `<tr class="group"><td colspan="${head.length}">${title}</td></tr>` : ''
    return heading + rows.map(([label, value, kind]) =>
      `<tr class="${kind ?? ''}">${cells('td', [label, ...periods.map((period) => format(value(period)))])}</tr>`).join('')
  })
  return `<table class="${style}"><thead><tr>${cells('th', head)}</tr></thead><tbody>${body.join('')}</tbody></table>`
}

// Leaves out a line when it is zero in every column, such as a one-time sale.
export const withoutEmpty = <T>(groups: Group<T>[], periods: T[]) =>
  groups.map((group) => ({ ...group, rows: group.rows.filter(([, value]) => periods.some((p) => value(p) !== 0)) }))

const mark = (look: Look) => `<svg class="mark" viewBox="0 0 20 20">${look.mark}</svg>`

export function page({ name, look }: Paper, title: string, number: string, content: string) {
  return `<section class="page">
    <header class="top"><span class="name">${mark(look)}${name}</span><span>${title}</span></header>
    ${content}
    <footer class="bottom"><span>Simulated company. All figures are invented, for learning only.</span><span>${number}</span></footer>
  </section>`
}

// ---------- Dates ----------

// Quarter 0 is the first quarter of financial year 2023–24, which starts in April 2023.
const FIRST_YEAR = 2023
const QUARTER_ENDS = ['30 June', '30 September', '31 December', '31 March']
export const ORDER = ['First', 'Second', 'Third', 'Last']

const calendarYear = (index: number) => FIRST_YEAR + Math.floor(index / 4) + (index % 4 === 3 ? 1 : 0)
export const quarterEnd = (index: number) => `${QUARTER_ENDS[index % 4]} ${calendarYear(index)}`
export const shortDate = (index: number) => quarterEnd(index).replace(/([A-Z][a-z]{2})[a-z]*/, '$1')
export const yearName = (year: number) => `${FIRST_YEAR + year}–${(FIRST_YEAR + year + 1) % 100}`
export const shortYear = (year: number) => `FY${(FIRST_YEAR + year + 1) % 100}`
export const quarterName = (index: number) => `Q${(index % 4) + 1}-${shortYear(Math.floor(index / 4))}`
export const annualName = shortYear

// The finished page. The caller passes the fonts and styles, so this file works anywhere.
export const webPage = (title: string, look: Look, css: string, pages: string[]) => `<!doctype html><html lang="en-IN">
<head><meta charset="utf-8"><title>${title}</title>
<style>${css}</style></head>
<body style="--brand: ${look.colour}; --tint: ${look.tint}">${pages.join('')}</body></html>`

// ---------- Annual report ----------

export function chart(title: string, unit: string, years: string[], values: number[], format: (value: number) => string) {
  const largest = Math.max(...values)
  const bars = values.map((v) => `<div class="bar">${format(v)}<i style="height: ${((v / largest) * 25).toFixed(2)}mm"></i></div>`)
  return `<div class="chart"><b>${title}</b><span>${unit}</span><div class="bars">${bars.join('')}</div>
    <div class="years">${years.map((year) => `<span>${year}</span>`).join('')}</div></div>`
}

// The last four quarters of a year, oldest first, with how a note about each one begins.
export const quartersOfYear = (yearIndex: number) =>
  ORDER.map((name, i) => ({ index: yearIndex * 4 + i, when: `In the ${name.toLowerCase()} quarter of the year,` }))

export const dividendNote = (dividend: number, yearIndex: number) => dividend > 0
  ? `The dividend of ₹${rupees(dividend)} a share for ${yearName(yearIndex)} will be paid in ${yearName(yearIndex + 1)}, so it is not in this year’s cash flow.`
  : `No dividend will be paid for ${yearName(yearIndex)}.`

// Puts an annual report together: a cover, the letter, the pages of accounts, and the risks.
export function buildAnnualReport(paper: Paper, yearIndex: number, parts: {
  words: Words
  accounts: [heading: string, content: string][]
  owners?: Owners[] // at the end of this year and the two before it, newest first
  promoters?: string // who the promoters are
  notes: string[]
}): string[] {
  const { words, accounts, owners, promoters = 'Promoters (the founding group)', notes } = parts
  const { name, look } = paper
  const title = `Annual report ${yearName(yearIndex)}`
  const letter = `<h1 style="max-width: 140mm">${words.letterTitle}</h1>
    <div class="letter">${words.letter.map((p) => `<p>${p}</p>`).join('')}
    <p class="sign">Managing Director and Chief Executive<br>${name}</p></div>`
  const ownersTable = owners ? `<h2>Who owns the company</h2>
    ${table(['Share of the company', ...owners.map((_, i) => shortDate((yearIndex - i) * 4 + 3))], owners, [
      { format: percent(1), rows: [
        [promoters, (o) => o.promoters], ['Foreign investors', (o) => o.foreign],
        ['Indian mutual funds and insurers', (o) => o.indianFunds], ['The public and others', (o) => o.public]] },
    ], 'tight')}` : ''
  const risks = `<h1>Risks and notes</h1><h2>What could go wrong</h2>
    <div class="risks">${words.risks.map(([risk, text]) => `<p style="margin: 0"><b>${risk}</b> ${text}</p>`).join('')}</div>
    ${ownersTable}
    <h2>Notes to the accounts</h2>
    <ol class="notes" style="font-size: 9.2pt; margin-top: 0">${notes.map((note) => `<li>${note}</li>`).join('')}</ol>
    <h2>About this report</h2>
    <p>${name} is a simulated company made for a learning project. It is not a real company, and it is not connected to any real one with a similar name. Every figure in this report was generated by a computer model, and no auditor has checked it. Please don’t use it to make real investment decisions.</p>`

  const pages = [['Letter to shareholders', letter], ...accounts, ['Risks and notes', risks]]
  const cover = `<section class="page cover">${mark(look)}<h1>${name}</h1>
    <p class="lead">${title}</p><p class="lead" style="font-size: 13pt; margin-top: 2mm">${words.motto}</p>
    <p class="simulated">Simulated company. All figures are invented, for learning only.</p></section>`
  return [cover, ...pages.map(([heading, content], i) =>
    page(paper, title, `${heading} · Page ${i + 2} of ${pages.length + 1}`, content))]
}
