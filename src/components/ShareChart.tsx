// A share's daily price over a chosen time. Move along it to read any day.
// The trading desk adds one more choice: the round being played, tick by tick.

import { useState, type ReactNode } from 'react'
import { dateOfDay } from '../engine/calendar.ts'
import { DAYS_PER_QUARTER, DAYS_PER_YEAR } from '../engine/calendar.ts'
import { Change } from './Change.tsx'
import { gridLines } from './gridLines.ts'
import { useChartReader } from './useChartReader.ts'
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
  // The chart of the round so far, and its change in percent. It is shown first.
  round?: { chart: ReactNode; change: number }
}

export function ShareChart({ name, closes, round }: Props) {
  const [range, setRange] = useState(ranges[2])
  const [showRound, setShowRound] = useState(round !== undefined)

  const first = Math.max(0, closes.length - 1 - range.days)
  const shown = closes.slice(first)
  const last = shown.length - 1
  const lines = gridLines(Math.min(...shown), Math.max(...shown))
  const low = Math.min(...shown, lines[0])
  const high = Math.max(...shown, lines.at(-1)!)

  // Positions are percentages, so the chart fits any size without measuring it.
  const toX = (i: number) => (i / last) * 100
  const toY = (price: number) => ((high - price) / (high - low)) * 100
  const path = shown.map((price, i) => `${i ? 'L' : 'M'}${toX(i).toFixed(2)} ${toY(price).toFixed(2)}`).join('')

  const { reading, isReading, slider } = useChartReader(last)
  const resultsDays = shown.map((_, i) => i).filter((i) => (first + i) % DAYS_PER_QUARTER === 0 && i > 0)
  const writeDate = range.days < DAYS_PER_YEAR ? dayAndMonth : monthAndYear
  const dates = [0, 0.25, 0.5, 0.75, 1].map((part) => Math.round(last * part))

  function choose(item: (typeof ranges)[number]) {
    setRange(item)
    setShowRound(false)
  }

  const readingText = `${rupees(shown[reading])} on ${longDate.format(dateOfDay(first + reading))}`
  const history = (
    <>
      <div
        className="share-chart-area"
        aria-label={`Price of ${name}, day by day`}
        aria-valuetext={readingText}
        {...slider}
      >
        {lines.map((price) => (
          <span key={price} className="share-chart-line" style={{ top: `${toY(price)}%` }}>
            {price.toLocaleString('en-IN')}
          </span>
        ))}
        {resultsDays.map((i) => (
          <span key={i} className="share-chart-results" style={{ left: `${toX(i)}%` }} />
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="share-chart-path" d={path} />
        </svg>
        {isReading && <span className="share-chart-cursor" style={{ left: `${toX(reading)}%` }} />}
        <span className="share-chart-dot" style={{ left: `${toX(reading)}%`, top: `${toY(shown[reading])}%` }} />
      </div>

      <div className="share-chart-dates" aria-hidden="true">
        {dates.map((i) => (
          <span key={i}>{writeDate.format(dateOfDay(first + i))}</span>
        ))}
      </div>
      <p className="share-chart-key">Dotted lines mark the days when results came out.</p>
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
          ) : !isReading ? (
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
