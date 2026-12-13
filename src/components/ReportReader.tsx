// Shows one of a bank's files over the page, at its real A4 size. The file sits in a
// frame, so its own styles and the website's styles can't affect each other.

import { useEffect, useRef, useState } from 'react'
import franklin from '@fontsource-variable/libre-franklin/files/libre-franklin-latin-wght-normal.woff2?url'
import franklinMore from '@fontsource-variable/libre-franklin/files/libre-franklin-latin-ext-wght-normal.woff2?url'
import newsreader from '@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2?url'
import newsreaderMore from '@fontsource-variable/newsreader/files/newsreader-latin-ext-wght-normal.woff2?url'
import fileStyles from '../files/bankFiles.css?raw'
import { webPage, type Look } from '../files/bankPages.ts'
import './ReportReader.css'

export interface BankFile {
  title: string
  look: Look
  pages: string[]
}

const PAGE_WIDTH = 794 // an A4 page on screen, in pixels

const font = (family: string, url: string, range: string) =>
  `@font-face { font-family: '${family}'; font-weight: 200 900; unicode-range: ${range}; src: url('${url}') format('woff2'); }`
const LETTERS = 'U+0000-00FF, U+2000-206F, U+2122'
const RUPEE_SIGN = 'U+20B9' // the rupee sign is in a second font file

const styles = [
  font('Libre Franklin', franklin, LETTERS),
  font('Libre Franklin', franklinMore, RUPEE_SIGN),
  font('Newsreader', newsreader, LETTERS),
  font('Newsreader', newsreaderMore, RUPEE_SIGN),
  fileStyles,
  // On screen, the pages lie on a desk. When printed, they are just pages.
  `@media screen {
    html { background: #33241f; }
    body { width: max-content; margin: 0 auto; padding: 12px; }
    .page { margin-bottom: 14px; background: #fff; }
    .cover { background: var(--brand); }
  }
  @media print { body { zoom: 1 !important; } }`,
].join('\n')

export function ReportReader({ file, onClose }: { file: BankFile; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [headings, setHeadings] = useState<string[]>([])
  const [large, setLarge] = useState(false)

  useEffect(() => {
    dialogRef.current!.showModal()
  }, [])

  // Fit the page to the frame, or show it bigger for reading on a phone.
  useEffect(() => {
    const frame = frameRef.current!
    const resize = () => {
      const body = frame.contentDocument?.body
      if (!body) return
      const fit = Math.min(1.2, frame.clientWidth / (PAGE_WIDTH + 24))
      body.style.zoom = String(large ? Math.max(1, fit * 1.5) : fit)
    }
    const watcher = new ResizeObserver(resize)
    watcher.observe(frame)
    frame.addEventListener('load', resize)
    return () => {
      watcher.disconnect()
      frame.removeEventListener('load', resize)
    }
  }, [large])

  function prepare() {
    const { contentDocument, contentWindow } = frameRef.current!
    const pages = [...contentDocument!.querySelectorAll('.page')]
    setHeadings(pages.map((page) => {
      if (page.classList.contains('cover')) return 'Cover'
      return page.querySelector('.letter') ? 'Letter to shareholders' : page.querySelector('h1')!.textContent
    }))
    // The frame keeps key presses to itself, so Escape has to be passed on.
    contentWindow!.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') dialogRef.current?.close()
    })
  }

  const goTo = (page: number) =>
    frameRef.current!.contentDocument!.querySelectorAll('.page')[page].scrollIntoView({ behavior: 'smooth' })

  return (
    <dialog className="reader night" ref={dialogRef} aria-label={file.title} onClose={onClose}>
      <div className="reader-bar">
        <p>{file.title}</p>
        <button aria-pressed={large} onClick={() => setLarge(!large)}>
          {large ? 'Fit page' : 'Zoom in'}
        </button>
        <button className="reader-print" onClick={() => frameRef.current!.contentWindow!.print()}>
          Print or save
        </button>
        <button className="reader-close" onClick={() => dialogRef.current!.close()}>
          Close
        </button>
      </div>
      <div className="reader-body">
        {headings.length > 1 && (
          <nav aria-label="Pages in this file">
            <ol>
              {headings.map((heading, i) => (
                <li key={i}>
                  <button onClick={() => goTo(i)}>{heading}</button>
                </li>
              ))}
            </ol>
          </nav>
        )}
        <iframe
          ref={frameRef}
          title={file.title}
          srcDoc={webPage(file.title, file.look, styles, file.pages)}
          onLoad={prepare}
        />
      </div>
    </dialog>
  )
}
