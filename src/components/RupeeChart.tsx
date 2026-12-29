// Two lines on one scale: what ₹100 in each company became, day by day. The first company
// has the dark line and the second has the light one.

import { dateOfDay, DAYS_PER_QUARTER } from '../engine/calendar.ts'
import { gridLines } from './gridLines.ts'
import type { useChartReader } from './useChartReader.ts'
import './RupeeChart.css'
import './ShareChart.css'

const monthAndYear = new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })

interface Props {
  worth: readonly [number[], number[]]
  firstDay: number
  label: string
  valueText: string // what is being read now, for screen readers
  reader: ReturnType<typeof useChartReader>
}

export function RupeeChart({ worth, firstDay, label, valueText, reader }: Props) {
  const all = worth.flat()
  const lines = gridLines(Math.min(...all), Math.max(...all))
  const low = Math.min(...all, lines[0])
  const high = Math.max(...all, lines.at(-1)!)
  const last = worth[0].length - 1
  const { reading, isReading, slider } = reader

  // Positions are percentages, so the chart fits any size without measuring it.
  const toX = (i: number) => (i / last) * 100
  const toY = (value: number) => ((high - value) / (high - low)) * 100
  const path = (values: number[]) =>
    values.map((value, i) => `${i ? 'L' : 'M'}${toX(i).toFixed(2)} ${toY(value).toFixed(2)}`).join('')
  const quarters = Array.from({ length: 5 }, (_, i) => firstDay + i * DAYS_PER_QUARTER)

  return (
    <div className="rupee-chart">
      <div className="share-chart-area" aria-label={label} aria-valuetext={valueText} {...slider}>
        {lines.map((value) => (
          <span key={value} className="share-chart-line" style={{ top: `${toY(value)}%` }}>
            ₹{value}
          </span>
        ))}
        <span className="rupee-chart-start" style={{ top: `${toY(100)}%` }} />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="share-chart-path second" d={path(worth[1])} />
          <path className="share-chart-path" d={path(worth[0])} />
        </svg>
        {isReading && <span className="share-chart-cursor" style={{ left: `${toX(reading)}%` }} />}
        <span className="share-chart-dot second" style={{ left: `${toX(reading)}%`, top: `${toY(worth[1][reading])}%` }} />
        <span className="share-chart-dot" style={{ left: `${toX(reading)}%`, top: `${toY(worth[0][reading])}%` }} />
      </div>
      <div className="share-chart-dates" aria-hidden="true">
        {quarters.map((day) => (
          <span key={day}>{monthAndYear.format(dateOfDay(day))}</span>
        ))}
      </div>
    </div>
  )
}
