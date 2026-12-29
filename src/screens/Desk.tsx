// The trading desk: share prices, the lead story with a chart, and the order form.

import { Fragment, useId, useMemo, useState, type ReactNode } from 'react'
import { Change } from '../components/Change.tsx'
import { PriceChart } from '../components/PriceChart.tsx'
import { RollingNumber } from '../components/RollingNumber.tsx'
import { ShareChart } from '../components/ShareChart.tsx'
import { TradeHistory } from '../components/TradeHistory.tsx'
import { stocks } from '../data/stocks.ts'
import { dateOfDay } from '../engine/calendar.ts'
import { allNews, type Story } from '../engine/companyNews.ts'
import { formatNumber, formatPercent, formatRupees } from '../engine/format.ts'
import { getResult, INVESTED_TICKS } from '../engine/game.ts'
import { getDay, ROUND_LENGTH } from '../engine/market.ts'
import { getDividends, getFee, getHoldingProfit, type Holding } from '../engine/portfolio.ts'
import { practiceQuantity } from '../engine/practice.ts'
import { GOAL } from '../engine/report.ts'
import { closesUpTo, worldOn } from '../engine/today.ts'
import type { RoundControls } from '../useRound.ts'
import './Desk.css'

const shortDate = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const weekday = new Intl.DateTimeFormat('en-IN', { weekday: 'long', timeZone: 'UTC' })

// The parts of the desk that a guide can point at.
export type DeskPart = 'bar' | 'shares' | 'story' | 'chart' | 'money' | 'order'

interface Props {
  round: RoundControls
  onReadResult?: () => void
  // Only while a guide is open: the part that can be used now, and what to do when a
  // company is chosen. Nothing looks chosen until then, so nothing looks recommended.
  guide?: { practice: boolean; focus: DeskPart; chosen: boolean; onChoose: (symbol: string) => void; onRead?: () => void }
}

export function Desk({ round, onReadResult, guide }: Props) {
  const [symbol, setSymbol] = useState('HDBCBANK')
  const { game, over, shutForResults } = round
  const { market, portfolio } = game
  const { game: number, opening, tick } = market
  const day = getDay(market)
  const stock = stocks.find((item) => item.symbol === symbol)!
  const started = tick > 0
  const practice = guide?.practice ?? false

  const closes = closesUpTo(number, day)
  // How far a share moved on the newest day.
  const moveOf = (name: string) => {
    const [before, last] = closes[name].slice(-2)
    return (last / before - 1) * 100
  }

  // The chosen share since the round started, in percent. "useMemo" keeps the same list
  // until something in it changes, so the chart doesn't start drawing again for nothing.
  const sinceStart = useMemo(() => {
    const prices = closesUpTo(number, opening.day + tick)[symbol].slice(opening.day)
    return prices.map((price) => (price / prices[0] - 1) * 100)
  }, [number, opening.day, tick, symbol])

  const news = allNews(number, day).filter((story) => story.day > opening.day)

  // Names a part, and switches it off while a guide is pointing somewhere else.
  const part = (name: DeskPart) => ({ 'data-part': name, inert: guide !== undefined && guide.focus !== name })

  function choose(name: string) {
    setSymbol(name)
    guide?.onChoose(name)
  }

  return (
    <main className="desk" id={practice ? undefined : 'desk'}>
      <div className="desk-bar" {...part('bar')}>
        <p className="desk-name">The Dalal Street Post</p>
        <p className="desk-date">
          <span>{shortDate.format(dateOfDay(day))}</span>
          {started && `, day ${tick} of ${ROUND_LENGTH}`}
        </p>
        <label>
          Speed{' '}
          <select value={round.speed} onChange={(event) => round.setSpeed(Number(event.target.value))}>
            {[1, 2, 3, 4, 5].map((speed) => (
              <option key={speed} value={speed}>
                {speed}x
              </option>
            ))}
          </select>
        </label>
        {over ? (
          <button className="desk-play" onClick={onReadResult}>
            Read the result
          </button>
        ) : (
          <button className="desk-play" onClick={round.togglePlaying}>
            {round.running ? 'Pause' : shutForResults ? 'Open the next day' : started ? 'Resume' : 'Start trading'}
          </button>
        )}
      </div>

      <div className="desk-columns">
        <div className="shares">
          <div className="share-list" {...part('shares')}>
            <h2>Share prices</h2>
            {stocks.map((item) => {
              const owned = portfolio.holdings[item.symbol]?.quantity
              const chosen = item.symbol === symbol && guide?.chosen !== false
              return (
                <Fragment key={item.symbol}>
                  <button className="share" aria-pressed={chosen} onClick={() => choose(item.symbol)}>
                    <span className="share-name">{item.name}</span>
                    <span className="share-price">
                      <RollingNumber text={formatNumber(market.prices[item.symbol])} />
                    </span>
                    <span className="share-sector">
                      {item.sector}
                      {owned && `, you own ${owned}`}
                    </span>
                    <Change percent={moveOf(item.symbol)} />
                  </button>
                  {/* The practice run has no company pages, because they belong to the real round. */}
                  {chosen && !practice && (
                    <p className="share-more">
                      <CompanyLink
                        symbol={item.symbol}
                        onOpen={() => {
                          round.pause()
                          guide?.onRead?.()
                        }}
                      >
                        Read about {item.name}
                      </CompanyLink>
                    </p>
                  )}
                </Fragment>
              )
            })}
          </div>
          <TradeHistory portfolio={portfolio} firstDay={opening.day} />
        </div>

        <section className="lead" aria-label="News and chart">
          <div {...part('story')}>
            <LeadStory round={round} news={news} links={!practice} />
          </div>
          <div {...part('chart')}>
            <div className="chart-title">
              <h2>{stock.name}</h2>
              <p>
                <RollingNumber text={formatRupees(market.prices[symbol])} /> <Change percent={moveOf(symbol)} />
              </p>
            </div>
            {/* A new key when trading starts, so the chart changes over to the round by itself. */}
            <ShareChart
              key={started ? 'round' : 'history'}
              name={stock.name}
              closes={closes[symbol]}
              round={
                started
                  ? {
                      change: sinceStart.at(-1)!,
                      chart: (
                        <PriceChart
                          values={sinceStart}
                          newsTicks={news.map((story) => story.day - opening.day)}
                          label={`${stock.name} has changed by ${formatPercent(sinceStart.at(-1)!)} since the start`}
                        />
                      ),
                    }
                  : undefined
              }
            />
            <p className="chart-foot">
              <span>
                {started ? 'Your round opened at' : 'Last closing price'} {formatRupees(opening.prices[symbol])}
              </span>
              <span>{shortDate.format(dateOfDay(opening.day))}</span>
            </p>
          </div>
        </section>

        <section className="order" aria-label="Your money and trades">
          <div {...part('money')}>
            <h2>Your money</h2>
            <Money round={round} />
          </div>
          <div {...part('order')}>
            <OrderForm
              key={symbol}
              symbol={symbol}
              name={stock.name}
              price={market.prices[symbol]}
              holding={portfolio.holdings[symbol]}
              dividends={getDividends(portfolio, symbol)}
              startQuantity={practice ? practiceQuantity(market.prices[symbol]) : 10}
              round={round}
            />
          </div>
        </section>
      </div>
    </main>
  )
}

// Opens a company's own page.
function CompanyLink({ symbol, onOpen, children }: { symbol: string; onOpen: () => void; children: ReactNode }) {
  function open() {
    onOpen() // reading stops the clock
    // Makes the browser's Back button return to the desk, not to the front page.
    window.history.replaceState(null, '', '#desk')
  }
  return (
    <a href={`#company/${symbol}`} onClick={open}>
      {children}
    </a>
  )
}

// What a holding has gained or lost so far.
function Profit({ amount }: { amount: number }) {
  const text = formatRupees(Math.abs(amount))
  if (text === formatRupees(0)) return <span>No gain or loss yet.</span>
  const up = amount > 0
  return (
    <span className={up ? 'gain' : 'loss'}>
      {up ? 'Up' : 'Down'} {text}.
    </span>
  )
}

// The newest story. Bigger news gets bigger type.
function LeadStory({ round, news, links }: { round: RoundControls; news: Story[]; links: boolean }) {
  const { over, shutForResults, game } = round
  const { market } = game

  // Everything that happened on the newest day with news, biggest first.
  const latest = news.filter((story) => story.day === news[0].day)
  let label = 'Simulated news'
  let headline = market.tick > 0 ? 'Trading is open and the wires are quiet' : lastCloseHeadline(market.game, getDay(market))
  let size = 'small'
  let more: Story[] = []
  let reaction: number | null = null // how prices moved because of the headline

  if (over) {
    label = 'Round over'
    headline = 'The closing bell rings'
    size = 'medium'
  } else if (latest.length > 0) {
    label = `Simulated news, ${shortDate.format(dateOfDay(latest[0].day))}`
    headline = latest[0].headline
    reaction = latest[0].reaction
    const move = Math.abs(reaction ?? 0)
    if (move >= 6) size = 'huge'
    else if (move >= 4) size = 'large'
    else if (move >= 2.5) size = 'medium'
    more = latest.slice(1)
    if (shutForResults) {
      headline = 'All eight companies publish their results'
      more = latest
    }
  }

  return (
    <div className="story" aria-live="polite">
      <p className="story-label">
        {label}
        {reaction !== null && <Change percent={reaction} />}
      </p>
      {/* A new key makes a new heading, which plays the printing animation again. */}
      <p key={`${label} ${headline}`} className={`story-headline ${size}`}>
        {headline}
      </p>
      {more.length > 0 && (
        <ul className="story-more">
          {more.map((story) => (
            <li key={story.headline}>
              {story.isResult && links ? (
                <CompanyLink symbol={story.name!} onOpen={round.pause}>
                  {story.headline}
                </CompanyLink>
              ) : (
                story.headline
              )}
              {story.reaction !== null && <Change percent={story.reaction} />}
            </li>
          ))}
        </ul>
      )}
      {!over && latest.some((story) => story.isDividend) && (
        <p className="story-note">
          Everyone who already owned the share gets this in cash. The company now has that much less, so it comes off the share price too, on
          top of the day’s other ups and downs.
        </p>
      )}
      {shutForResults && !over && (
        <p className="story-note">The market has shut for the day, so the clock has stopped. Prices will react when it opens again.</p>
      )}
    </div>
  )
}

// Before the round starts, the story is how the market ended its last trading day.
function lastCloseHeadline(game: number, day: number): string {
  const { index } = worldOn(game, day).market
  const move = (index[day] / index[day - 1] - 1) * 100
  const when = weekday.format(dateOfDay(day))
  const size = Math.abs(move).toFixed(1)
  if (size === '0.0') return `Shares closed flat on ${when}`
  return `Shares closed ${size}% ${move > 0 ? 'higher' : 'lower'} on ${when}`
}

function Money({ round }: { round: RoundControls }) {
  const { totalValue, returnPercent } = getResult(round.game)
  return (
    <dl className="money">
      <div className="money-total">
        <dt>Total value</dt>
        <dd>
          <RollingNumber text={formatRupees(totalValue)} />
        </dd>
      </div>
      <div>
        <dt>Return</dt>
        <dd>
          <Change percent={returnPercent} />
        </dd>
      </div>
      <div>
        <dt>Cash left</dt>
        <dd>{formatRupees(round.game.portfolio.cash)}</dd>
      </div>
      <div>
        <dt>Dividends so far</dt>
        <dd>{formatRupees(getDividends(round.game.portfolio))}</dd>
      </div>
      <div className="money-goal">
        <dt>Goal</dt>
        <dd>
          {GOAL}
          <span>
            Counts once half your money has been in shares for {INVESTED_TICKS} days. So far:{' '}
            {round.game.record.investedTicks}
          </span>
        </dd>
      </div>
    </dl>
  )
}

interface OrderFormProps {
  symbol: string
  name: string
  price: number
  holding: Holding | undefined
  dividends: number // rupees this company has paid the player in this round
  startQuantity: number // the number of shares already filled in
  round: RoundControls
}

function OrderForm({ symbol, name, price, holding, dividends, startQuantity, round }: OrderFormProps) {
  const inputId = useId()
  const [text, setText] = useState(String(startQuantity))
  const quantity = text.trim() === '' ? NaN : Number(text)
  const value = quantity > 0 ? quantity * price : 0

  return (
    <form className="order-form" onSubmit={(event) => event.preventDefault()}>
      <h2>{name}</h2>
      <p className="order-owned">
        {holding ? (
          <>
            You own {holding.quantity}, bought at {formatNumber(holding.averagePrice)} on average.{' '}
            <Profit amount={getHoldingProfit(holding, price)} />
            {dividends > 0 && ` It has also paid you ${formatRupees(dividends)} in dividends.`}
          </>
        ) : (
          'You own no shares'
        )}
      </p>
      <label htmlFor={inputId}>Number of shares</label>
      <input
        id={inputId}
        inputMode="numeric"
        autoComplete="off"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <p className="order-cost">
        {formatRupees(value)} plus a {formatRupees(value ? getFee(quantity, price) : 0)} fee
      </p>
      <div className="order-buttons">
        <button type="button" disabled={round.over || round.shutForResults} onClick={() => round.placeTrade('buy', symbol, quantity)}>
          Buy
        </button>
        <button type="button" disabled={round.over || round.shutForResults} onClick={() => round.placeTrade('sell', symbol, quantity)}>
          Sell
        </button>
      </div>
      <p className="order-message" role="status">
        {round.shutForResults ? 'You can trade once the next day has opened.' : round.message}
      </p>
    </form>
  )
}
