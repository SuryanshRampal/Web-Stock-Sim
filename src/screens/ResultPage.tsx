// The front page printed at the end of a round. If the market rose it is the day
// edition with the bull, and if it fell it is the night edition with the bear.

import { useEffect, useRef } from 'react'
import { ReturnChart } from '../components/ReturnChart.tsx'
import { formatNumber, formatPercent, formatRupees } from '../engine/format.ts'
import { getMarkets, INVESTED_TICKS, type Game } from '../engine/game.ts'
import { ROUND_LENGTH } from '../engine/market.ts'
import { getReport } from '../engine/report.ts'
import type { ScenarioName } from '../engine/scenarios.ts'
import './ResultPage.css'

interface Props {
  game: Game
  onPractice: () => void
  onChallenge: () => void
  onClose: () => void
}

const marketNames: Record<ScenarioName, string> = {
  'Bull Market': 'a bull market',
  'Bear Market': 'a bear market',
  Sideways: 'a sideways market',
  Crash: 'a crash',
  Realistic: 'a changing market',
}

export function ResultPage({ game, onPractice, onChallenge, onClose }: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Move the keyboard and screen readers to the new page.
  useEffect(() => headingRef.current?.focus({ preventScroll: true }), [])

  const markets = getMarkets(game)
  const report = getReport(game)
  if (!markets || !report) return null

  const changed = markets.length > 1
  const name = marketNames[markets[0]]
  const secret = game.mode === 'challenge'
  let headline = `You traded through ${changed ? 'a changing market' : name}`
  if (secret) headline = changed ? 'It was never just one market' : `It was ${name} all along`

  const fell = report.holdReturn < 0
  const gap = report.yourReturn - report.holdReturn
  return (
    <div className={`result ${fell ? 'night' : 'day'}`} role="dialog" aria-labelledby="result-title">
      <div className="result-top">
        <p className="result-name">The Dalal Street Post</p>
        <p>{secret ? 'Secret market' : 'Practice'}, final edition</p>
        <button onClick={onClose}>Back to the desk</button>
      </div>

      <div className="result-page">
        <div className="result-story">
          <h2 id="result-title" ref={headingRef} tabIndex={-1}>
            {headline}
          </h2>
          <p className="result-summary">
            {changed && `It went from ${markets.map((market) => marketNames[market]).join(' to ')}. `}
            You finished {describeReturn(report.yourReturn)}, {formatNumber(Math.abs(gap))} points{' '}
            {gap < 0 ? 'behind' : 'ahead of'} buy and hold.
          </p>
        </div>

        <div className="result-picture" aria-hidden="true" />

        <ReturnChart you={game.record.you} hold={game.record.hold} flipped={fell} />

        <section className="card" aria-label="Report card">
          <p className={`stamp ${report.verdict.replace(' ', '-')}`}>
            {report.verdict === 'not graded' ? 'Not graded' : `Goal ${report.verdict}`}
          </p>
          <p className="card-goal">{report.goal}</p>
          {report.verdict === 'not graded' && (
            <p className="card-note">
              Not enough invested to grade. Keep at least half your money in shares for{' '}
              {INVESTED_TICKS} ticks.
            </p>
          )}
          <dl>
            <Row label="Your return" value={formatPercent(report.yourReturn)} />
            <Row label="Buy and hold" value={formatPercent(report.holdReturn)} />
            <Row label="Your biggest fall" value={formatPercent(report.biggestFall)} />
            <Row label="Half invested or more" value={`${report.investedTicks} of ${ROUND_LENGTH} ticks`} />
            <Row label={`Fees on ${report.trades} ${report.trades === 1 ? 'trade' : 'trades'}`} value={formatRupees(report.feesPaid)} />
          </dl>
          <div className="card-buttons">
            <button onClick={onChallenge}>Trade another secret market</button>
            <button onClick={onPractice}>Practise one you choose</button>
          </div>
        </section>
      </div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

function describeReturn(percent: number): string {
  const text = formatPercent(Math.abs(percent))
  if (text === '0.00%') return 'where you started'
  return `${percent < 0 ? 'down' : 'up'} ${text}`
}
