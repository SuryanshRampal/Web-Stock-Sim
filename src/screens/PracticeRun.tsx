// The practice run for first-time visitors. It opens over the page, shows the real trading
// desk with practice money, and points at one thing at a time. The player goes on by using
// the desk itself, not by pressing "Next" on a list of tips.

import { useEffect, useState, type CSSProperties } from 'react'
import { Guide } from '../components/Guide.tsx'
import { stocks } from '../data/stocks.ts'
import { formatRupees } from '../engine/format.ts'
import { getResult, type Game } from '../engine/game.ts'
import { getDay, ROUND_LENGTH } from '../engine/market.ts'
import { STARTING_CASH } from '../engine/portfolio.ts'
import { practiceQuantity, practiceStep, worstFall, type PracticeStep } from '../engine/practice.ts'
import { DAYS_PER_YEAR } from '../engine/calendar.ts'
import { closesUpTo, worldOn } from '../engine/today.ts'
import { useLeaving } from '../useLeaving.ts'
import { useRound } from '../useRound.ts'
import { Desk, type DeskPart } from './Desk.tsx'
import './PracticeRun.css'

// What to keep sharp in each step.
const focusOf: Record<PracticeStep, DeskPart> = {
  choose: 'shares',
  chart: 'chart',
  buy: 'order',
  clock: 'bar',
  running: 'money',
  news: 'story',
  open: 'bar',
  sell: 'order',
  outcome: 'money',
}

// Letting the clock run is part of the step that starts it.
const numberOf: Record<PracticeStep, number> = {
  choose: 1, chart: 2, buy: 3, clock: 4, running: 4, news: 5, open: 6, sell: 7, outcome: 8,
}
const STEPS = 8

interface Props {
  from: { x: number; y: number } // the middle of the button that opened it
  waiting: boolean // is there a real round to go back to?
  onSkip: () => void
  onFinish: () => void
}

export function PracticeRun(props: Props) {
  // A new key starts the whole run again.
  const [attempt, setAttempt] = useState(0)
  return <Run key={attempt} first={attempt === 0} {...props} onAgain={() => setAttempt(attempt + 1)} />
}

function Run({ first, from, waiting, onSkip, onFinish, onAgain }: Props & { first: boolean; onAgain: () => void }) {
  const round = useRound(true)
  const [symbol, setSymbol] = useState(stocks[0].symbol)
  const [chosen, setChosen] = useState(false)
  const [chartRead, setChartRead] = useState(false)
  const [newsRead, setNewsRead] = useState(false)
  const { leaving, leave } = useLeaving()

  const step = practiceStep(round.game, { chosen, chartRead, newsRead }, round.running)
  const focus = focusOf[step]

  // One day is enough to see how prices react to the results.
  const enough = step === 'sell' || step === 'outcome'
  const { pause } = round
  useEffect(() => {
    if (enough) pause()
    // "pause" is a new function every time, but it always does the same thing.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [enough])

  let onNext: (() => void) | undefined
  let onBack: (() => void) | undefined
  if (step === 'chart') onNext = () => setChartRead(true)
  if (step === 'news') onNext = () => setNewsRead(true)
  if (step === 'chart') onBack = () => setChosen(false)
  if (step === 'buy') onBack = () => setChartRead(false)
  if (step === 'open' && !round.running) onBack = () => setNewsRead(false)

  return (
    <div
      className={`practice ${first ? 'opening' : ''} ${leaving ? 'leaving' : ''}`}
      style={{ '--from-x': `${from.x}px`, '--from-y': `${from.y}px` } as CSSProperties}
    >
      <div className="practice-scroll" data-scroller data-step={step}>
        <div className="practice-desk">
          <Desk
            round={round}
            guide={{
              practice: true,
              focus,
              chosen,
              onChoose(name) {
                setSymbol(name)
                setChosen(true)
              },
            }}
          />
        </div>
        <Guide
          label="Practice run"
          focus={focus}
          step={step}
          number={numberOf[step]}
          total={STEPS}
          leaving={leaving}
          write={(name) => <Words step={name} game={round.game} symbol={symbol} />}
          onNext={onNext}
          onBack={onBack}
          onSkip={() => leave(onSkip)}
          ending={step === 'outcome' && (
            <>
              <button className="guide-quiet" onClick={onAgain}>
                Do it again
              </button>
              <button onClick={() => leave(onFinish)}>{waiting ? 'Back to your round' : 'Play for real'}</button>
            </>
          )}
        />
      </div>
    </div>
  )
}

const percent = (value: number, digits = 1) => `${Math.abs(value).toFixed(digits)}%`

function Words({ step, game, symbol }: { step: PracticeStep; game: Game; symbol: string }) {
  const { market, portfolio } = game
  const { name } = stocks.find((stock) => stock.symbol === symbol)!
  const day = getDay(market)

  switch (step) {
    case 'choose': return (
      <>
        <h2>Pick a company</h2>
        <p>Buying a share means owning a tiny piece of a company. Tap any of these eight to look closer.</p>
      </>
    )
    case 'chart': {
      const year = closesUpTo(market.game, day)[symbol].slice(-DAYS_PER_YEAR - 1)
      return (
        <>
          <h2>See where its price has been</h2>
          <p>
            This line is the price of one {name} share over the last year. Up means it got more expensive. On the way, it once fell{' '}
            {worstFall(year).toFixed(0)}% from a high point.
          </p>
        </>
      )
    }
    case 'buy': {
      const cost = practiceQuantity(market.opening.prices[symbol]) * market.opening.prices[symbol]
      return (
        <>
          <h2>Buy a few shares</h2>
          <p>
            You have {formatRupees(STARTING_CASH).replace('.00', '')} of practice money. The number filled in costs about{' '}
            {Math.round((cost / STARTING_CASH) * 100)}% of it. Tap Buy.
          </p>
        </>
      )
    }
    case 'clock': return (
      <>
        <h2>Now let time pass</h2>
        <p>Prices stand still until you start the clock. Then a day passes every second. You can pause or change the speed whenever you like. Tap Start trading.</p>
      </>
    )
    case 'running': return (
      <>
        <h2>Watch your money</h2>
        <p>It changes every day, because the price does. Nobody knows which way tomorrow will go.</p>
      </>
    )
    case 'news': return (
      <>
        <h2>The clock stopped for news</h2>
        <p>Every three months, companies say how much they earned. The market has shut, so prices haven’t reacted yet.</p>
      </>
    )
    case 'open': return (
      <>
        <h2>See how prices react</h2>
        <p>Good news doesn’t always lift a price, because people may have expected even more. Tap Open the next day.</p>
      </>
    )
    case 'sell': {
      const move = (market.prices[symbol] / portfolio.trades[0].price - 1) * 100
      return (
        <>
          <h2>Now sell your shares</h2>
          <p>
            {name} {move < 0 ? 'fell' : 'rose'} {percent(move)} since you bought it. Selling turns your shares back into cash at today’s
            price. Tap Sell.
          </p>
        </>
      )
    }
    case 'outcome': {
      const { profit, returnPercent } = getResult(game)
      const { price, quantity } = portfolio.trades[0]
      const move = (market.prices[symbol] / price - 1) * 100
      const invested = Math.round(((price * quantity) / STARTING_CASH) * 100)
      const { index } = worldOn(market.game, day).market
      const wholeMarket = (index[day] / index[market.opening.day] - 1) * 100
      return (
        <>
          <h2>
            You {profit < 0 ? 'lost' : 'made'} {formatRupees(Math.abs(profit))}
          </h2>
          <p>
            {name} {move < 0 ? 'fell' : 'rose'} {percent(move)}, while the whole market {wholeMarket < 0 ? 'fell' : 'rose'} {percent(wholeMarket)}.
            You had put {invested}% of your money in, so your total changed by {invested < 50 && 'only '}
            {percent(returnPercent, 2)}.
          </p>
          <p>A real round lasts {ROUND_LENGTH} trading days, about six months. Read about a company before you buy it.</p>
        </>
      )
    }
  }
}
