// The front page printed at the end of a round. If shares rose it is the day edition
// with the bull, and if they fell it is the night edition with the bear.

import { useEffect, useRef } from 'react'
import { Change } from '../components/Change.tsx'
import { ReturnChart } from '../components/ReturnChart.tsx'
import { whySteps, type WhyStep } from '../data/readingSteps.ts'
import { dateOfDay } from '../engine/calendar.ts'
import { allNews } from '../engine/companyNews.ts'
import { formatNumber, formatPercent, formatRupees } from '../engine/format.ts'
import { INVESTED_TICKS, type Game } from '../engine/game.ts'
import { getDay, ROUND_LENGTH } from '../engine/market.ts'
import { getReport, GOAL } from '../engine/report.ts'
import { usePageGuide } from '../usePageGuide.ts'
import { useWasSeen } from '../useWasSeen.ts'
import { WhyGuide } from './WhyGuide.tsx'
import { WhyMoved } from './WhyMoved.tsx'
import './ResultPage.css'

interface Props {
  game: Game
  onStart: () => void
  onClose: () => void
}

const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const STORIES = 5 // how many of the round's stories to print

export function ResultPage({ game, onStart, onClose }: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const whyRef = useRef<HTMLHeadingElement>(null)
  const guide = usePageGuide<WhyStep>('why', whySteps[0], useWasSeen(whyRef))
  const { guided } = guide

  // Move the keyboard and screen readers to the new page.
  useEffect(() => headingRef.current?.focus({ preventScroll: true }), [])

  function showWhy() {
    whyRef.current!.focus({ preventScroll: true })
    whyRef.current!.scrollIntoView()
  }

  const report = getReport(game)
  const { holdReturn, holdFall } = report
  const fell = holdReturn < 0
  const gap = report.yourReturn - holdReturn
  return (
    <div className={`result ${fell ? 'night' : 'day'}`} role="dialog" aria-labelledby="result-title" data-scroller>
      <div className="result-top" inert={guided}>
        <p className="result-name">The Dalal Street Post</p>
        <p>Final edition</p>
        <button onClick={onClose}>Back to the desk</button>
      </div>

      <div className="result-page" inert={guided}>
        <div className="result-story">
          <h2 id="result-title" ref={headingRef} tabIndex={-1}>
            {describeMarket(holdReturn, holdFall)}
          </h2>
          <p className="result-summary">
            You finished {describeReturn(report.yourReturn)}, {formatNumber(Math.abs(gap))} points{' '}
            {gap < 0 ? 'behind' : 'ahead of'} buy and hold.
          </p>
          <BiggestStories game={game} />
        </div>

        <div className="result-picture" aria-hidden="true" />

        <ReturnChart you={game.record.you} hold={game.record.hold} flipped={fell} />

        <section className="card" aria-label="Report card">
          <p className={`stamp ${report.verdict.replace(' ', '-')}`}>
            {report.verdict === 'not graded' ? 'Not graded' : `Goal ${report.verdict}`}
          </p>
          <p className="card-goal">{GOAL}</p>
          {report.verdict === 'not graded' && (
            <p className="card-note">
              Not enough invested to grade. Keep at least half your money in shares for {INVESTED_TICKS} days.
            </p>
          )}
          <dl>
            <Row label="Your return" value={formatPercent(report.yourReturn)} />
            <Row label="Buy and hold" value={formatPercent(holdReturn)} />
            <Row label="Your biggest fall" value={formatPercent(report.biggestFall)} />
            <Row label="Its biggest fall" value={formatPercent(holdFall)} />
            <Row label="Half invested or more" value={`${report.investedTicks} of ${ROUND_LENGTH} days`} />
            <Row label={`Fees on ${report.trades} ${report.trades === 1 ? 'trade' : 'trades'}`} value={formatRupees(report.feesPaid)} />
            <Row label="Dividends received" value={formatRupees(report.dividends)} />
          </dl>
          <div className="card-buttons">
            <button onClick={onStart}>Start a new round</button>
            <button onClick={showWhy}>See why shares moved</button>
          </div>
        </section>
      </div>

      <WhyMoved game={game} heading={whyRef} guide={guide} />
      {guide.step && <WhyGuide step={guide.step} onStep={guide.setStep} onClose={guide.close} />}
    </div>
  )
}

// The stories that moved prices most, in the order they happened.
function BiggestStories({ game }: { game: Game }) {
  const { market } = game
  const stories = allNews(market.game, getDay(market))
    .filter((story) => story.day > market.opening.day && story.reaction !== null)
    .sort((a, b) => Math.abs(b.reaction!) - Math.abs(a.reaction!))
    .slice(0, STORIES)
    .sort((a, b) => a.day - b.day)
  return (
    <section className="result-news" aria-labelledby="result-news-title">
      <h3 id="result-news-title">What moved prices</h3>
      <ul>
        {stories.map((story) => (
          <li key={`${story.day} ${story.headline}`}>
            <time>{shortDate.format(dateOfDay(story.day))}</time>
            <span>{story.headline}</span>
            <Change percent={story.reaction!} />
          </li>
        ))}
      </ul>
    </section>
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

// What buying and holding every share would have been like.
function describeMarket(percent: number, biggestFall: number): string {
  const size = Math.abs(percent).toFixed(0)
  if (size === '0') return biggestFall > 10 ? 'Shares went a long way to end up nowhere' : 'Shares went nowhere in six months'
  if (percent < 0) return `Shares lost ${size}% in six months`
  return biggestFall > 12 ? `Shares gained ${size}%, but not without a scare` : `Shares gained ${size}% in six months`
}

function describeReturn(percent: number): string {
  const text = formatPercent(Math.abs(percent))
  if (text === '0.00%') return 'where you started'
  return `${percent < 0 ? 'down' : 'up'} ${text}`
}
