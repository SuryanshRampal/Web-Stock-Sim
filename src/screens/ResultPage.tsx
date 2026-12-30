// The front page printed at the end of a round. If the player made money it is the day
// edition with the bull, and if they lost money it is the night edition with the bear.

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
  const { yourReturn, holdReturn, holdFall } = report
  const lost = Number(yourReturn.toFixed(2)) < 0
  const gap = yourReturn - holdReturn
  return (
    <div className={`result ${lost ? 'night' : 'day'}`} role="dialog" aria-labelledby="result-title" data-scroller>
      <div className="result-top" inert={guided}>
        <p className="result-name">The Dalal Street Post</p>
        <p>Final edition</p>
        <button onClick={onClose}>Back to the desk</button>
      </div>

      <div className="result-page" inert={guided}>
        <div className="result-story">
          <h2 id="result-title" ref={headingRef} tabIndex={-1}>
            {describeRound(yourReturn, holdReturn)}
          </h2>
          <p className="result-summary">
            If you had split your money equally across all eight shares and left it alone, you’d be {describeReturn(holdReturn)}. That
            is called buy and hold, and you finished {formatNumber(Math.abs(gap))} points {gap < 0 ? 'behind' : 'ahead of'} it.
          </p>
          <BiggestStories game={game} />
        </div>

        <div className="result-picture" aria-hidden="true" />

        <ReturnChart you={game.record.you} hold={game.record.hold} flipped={lost} />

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
            <Row label="Your return" value={formatPercent(yourReturn)} />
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

// The player's own result comes first, and then the average of the eight shares.
function describeRound(you: number, shares: number): string {
  const [size, sharesSize] = [formatPercent(Math.abs(you)), Math.abs(shares).toFixed(0)]
  const yours = size === '0.00%' ? 'You ended where you started' : `You ${you < 0 ? 'lost' : 'gained'} ${size}`
  return `${yours} while shares ${sharesSize === '0' ? 'went nowhere' : `${shares < 0 ? 'fell' : 'rose'} ${sharesSize}%`}`
}

function describeReturn(percent: number): string {
  const text = formatPercent(Math.abs(percent))
  if (text === '0.00%') return 'back where you started'
  return `${percent < 0 ? 'down' : 'up'} ${text}`
}
