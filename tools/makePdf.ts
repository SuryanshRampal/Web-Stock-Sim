// Prints web pages to PDF files with Google Chrome.

import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { webPage, type Look } from '../src/files/bankPages.ts'

const project = join(import.meta.dirname, '..')
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

export interface FileToMake {
  name: string // without .pdf
  title: string
  look: Look
  pages: string[]
}

// Fonts are packed into the page, so the PDF looks the same on every computer.
function font(family: string, file: string, range: string) {
  const path = join(project, `node_modules/@fontsource-variable/${file}-wght-normal.woff2`)
  const data = readFileSync(path).toString('base64')
  return `@font-face { font-family: '${family}'; font-weight: 200 900; unicode-range: ${range}; src: url(data:font/woff2;base64,${data}) format('woff2'); }`
}
const LATIN = 'U+0000-00FF, U+2000-206F, U+2122'
const RUPEE_SIGN = 'U+20B9'

export function makePdfs(folder: string, files: FileToMake[]) {
  const css = [
    font('Libre Franklin', 'libre-franklin/files/libre-franklin-latin', LATIN),
    font('Libre Franklin', 'libre-franklin/files/libre-franklin-latin-ext', RUPEE_SIGN),
    font('Newsreader', 'newsreader/files/newsreader-latin', LATIN),
    font('Newsreader', 'newsreader/files/newsreader-latin-ext', RUPEE_SIGN),
    readFileSync(join(project, 'src/files/bankFiles.css'), 'utf8'),
  ].join('\n')

  mkdirSync(folder, { recursive: true })
  const temp = mkdtempSync(join(tmpdir(), 'bank-files-'))
  try {
    for (const { name, title, look, pages } of files) {
      const html = join(temp, `${name}.html`)
      writeFileSync(html, webPage(title, look, css, pages))
      execFileSync(CHROME, ['--headless', `--user-data-dir=${join(temp, 'chrome')}`, '--no-pdf-header-footer',
        `--print-to-pdf=${join(folder, `${name}.pdf`)}`, `file://${html}`], { stdio: 'ignore', timeout: 60000 })
      console.log(`Made ${name}.pdf (${pages.length} ${pages.length === 1 ? 'page' : 'pages'})`)
    }
  } finally {
    rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
}
