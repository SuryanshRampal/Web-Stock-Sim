// A share's daily price over a chosen time. Move along it to read any day.
// The trading desk adds one more choice: the round being played, tick by tick.

import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { dateOfDay } from '../engine/calendar.ts'
import { DAYS_PER_QUARTER, DAYS_PER_YEAR } from '../engine/shareMarket.ts'
import { Change } from './Change.tsx'
import './ShareChart.css'

const ranges = [
  { name: '1 month', days: 21 },
  { name: '6 months', days: DAYS_PER_YEAR / 2 },
  { name: '1 year', days: DAYS_PER_YEAR },
  { name: 'All', days: Infinity },
]

const longDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const dayAndMonth = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const monthAndYear = new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })
const rupees = (price: number) => `₹${price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

interface Props {
  name: string
  closes: number[] // the closing price on every trading day
  livePrice?: number // the price in the round being played. It is added to the right end.
  hasResults?: boolean // marks the days when results came out
  // The chart of the round so far, and its change in percent. It is shown first.
  round?: { chart: ReactNode; change: number }
}

export function ShareChart({ name, closes, livePrice, hasResults = true, round }: Props) {
  const prices = livePrice === undefined ? closes : [...closes, livePrice]
  const [range, setRange] = useState(ranges[2])
  const [showRound, setShowRound] = useState(round !== undefined)
  const [pointed, setPointed] = useState<number | null>(null) // the day being read, counted from the left

  const first = Math.max(0, prices.length - 1 - range.days)
  const shown = prices.slice(first)
  const last = shown.length - 1
  const lines = gridLines(Math.min(...shown), Math.max(...shown))
  const low = Math.min(...shown, lines[0])
  const high = Math.max(...shown, lines.at(-1)!)

  // Positions are percentages, so the chart fits any size without measuring it.
  const toX = (i: number) => (i / last) * 100
  const toY = (price: number) => ((high - price) / (high - low)) * 100
  const path = shown.map((price, i) => `${i ? 'L' : 'M'}${toX(i).toFixed(2)} ${toY(price).toFixed(2)}`).join('')

  const reading = pointed === null ? last : Math.min(pointed, last)
  const resultsDays = shown.map((_, i) => i).filter((i) => (first + i) % DAYS_PER_QUARTER === 0 && i > 0)
  const writeDate = range.days < DAYS_PER_YEAR ? dayAndMonth : monthAndYear
  const dates = [0, 0.25, 0.5, 0.75, 1].map((part) => Math.round(last * part))

  function choose(item: (typeof ranges)[number]) {
    setRange(item)
    setShowRound(false)
  }

  function follow(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const part = (event.clientX - box.left) / box.width
    setPointed(Math.round(Math.min(1, Math.max(0, part)) * last))
  }

  function moveWithKeys(event: KeyboardEvent) {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, PageDown: -20, PageUp: 20 }
    const step = steps[event.key]
    if (!step) return
    event.preventDefault()
    setPointed(Math.min(last, Math.max(0, reading + step)))
  }

  const isLive = first + reading === closes.length
  const readingText = `${rupees(shown[reading])} ${isLive ? 'now' : `on ${longDate.format(dateOfDay(first + reading))}`}`
  const history = (
    <>
      <div
        className="share-chart-area"
        role="slider"
        tabIndex={0}
        aria-label={`Price of ${name}, day by day`}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={reading}
        aria-valuetext={readingText}
        onPointerMove={follow}
        onPointerDown={follow}
        onPointerLeave={() => setPointed(null)}
        onKeyDown={moveWithKeys}
        onBlur={() => setPointed(null)}
      >
        {lines.map((price) => (
          <span key={price} className="share-chart-line" style={{ top: `${toY(price)}%` }}>
            {price.toLocaleString('en-IN')}
          </span>
        ))}
        {hasResults && resultsDays.map((i) => (
          <span key={i} className="share-chart-results" style={{ left: `${toX(i)}%` }} />
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="share-chart-path" d={path} />
        </svg>
        {pointed !== null && <span className="share-chart-cursor" style={{ left: `${toX(reading)}%` }} />}
        <span className="share-chart-dot" style={{ left: `${toX(reading)}%`, top: `${toY(shown[reading])}%` }} />
      </div>

      <div className="share-chart-dates" aria-hidden="true">
        {dates.map((i) => (
          <span key={i}>{first + i === closes.length ? 'Now' : writeDate.format(dateOfDay(first + i))}</span>
        ))}
      </div>
      {hasResults && <p className="share-chart-key">Dotted lines mark the days when results came out.</p>}
    </>
  )

  return (
    <div className="share-chart">
      <div className="share-chart-top">
        <p>
          {round && showRound ? (
            <>
              <Change percent={round.change} /> since your round started
            </>
          ) : pointed === null ? (
            <>
              <Change percent={(shown[last] / shown[0] - 1) * 100} /> since {longDate.format(dateOfDay(first))}
            </>
          ) : (
            readingText
          )}
        </p>
        <div className="share-chart-ranges" role="group" aria-label="Time shown">
          {round && (
            <button aria-pressed={showRound} onClick={() => setShowRound(true)}>
              This round
            </button>
          )}
          {ranges.map((item) => (
            <button key={item.name} aria-pressed={item === range && !(round && showRound)} onClick={() => choose(item)}>
              {item.name}
            </button>
          ))}
        </div>
      </div>

      {round && showRound ? <div className="share-chart-round">{round.chart}</div> : history}
    </div>
  )
}

// Three to six round prices to draw lines at, such as 600, 700 and 800.
function gridLines(low: number, high: number): number[] {
  const rough = (high - low) / 4
  const size = 10 ** Math.floor(Math.log10(rough))
  const step = size * [1, 2, 5, 10].find((times) => size * times >= rough)!
  const lines: number[] = []
  for (let price = Math.ceil(low / step) * step; price <= high; price += step) lines.push(price)
  return lines
}
