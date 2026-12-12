// The trading desk: share prices, the lead story with a chart, and the order form.

import { useState } from 'react'
import { PriceChart } from '../components/PriceChart.tsx'
import { RollingNumber } from '../components/RollingNumber.tsx'
import { TradeHistory } from '../components/TradeHistory.tsx'
import { stocks } from '../data/stocks.ts'
import { formatNumber, formatPercent, formatRupees } from '../engine/format.ts'
import {
  getResult,
  INVESTED_TICKS,
  practiceScenarios,
  type PracticeScenario,
} from '../engine/game.ts'
import { ROUND_LENGTH } from '../engine/market.ts'
import { getFee, getHoldingProfit, type Holding } from '../engine/portfolio.ts'
import { getGoal } from '../engine/report.ts'
import type { RoundControls } from '../useRound.ts'
import './Desk.css'

export function Desk({ round, onReadResult }: { round: RoundControls; onReadResult: () => void }) {
  const [symbol, setSymbol] = useState('TRCS')
  const { game, history, over } = round
  const { market, portfolio, mode } = game
  const stock = stocks.find((item) => item.symbol === symbol)!
  const price = market.prices[symbol]
  const change = history[symbol].at(-1)!

  return (
    <main className="desk" id="desk">
      <div className="desk-bar">
        <p className="desk-name">The Dalal Street Post</p>
        {mode === 'challenge' ? (
          <p>{over ? 'Secret market, now revealed' : 'Secret market'}</p>
        ) : (
          <label>
            Market{' '}
            <select
              value={market.scenario.name}
              disabled={over}
              onChange={(event) => round.changeMarket(event.target.value as PracticeScenario)}
            >
              {practiceScenarios.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
        )}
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
        <button onClick={round.breakNews} disabled={over}>
          Break some news
        </button>
        {over ? (
          <button className="desk-play" onClick={onReadResult}>
            Read the result
          </button>
        ) : (
          <button className="desk-play" onClick={round.togglePlaying}>
            {round.running ? 'Pause' : market.tick > 0 ? 'Resume' : 'Start trading'}
          </button>
        )}
      </div>

      <div className="desk-columns">
        <div className="shares">
          <h2>Share prices</h2>
          {stocks.map((item) => {
            const move = history[item.symbol].at(-1)!
            const owned = portfolio.holdings[item.symbol]?.quantity
            return (
              <button
                key={item.symbol}
                className="share"
                aria-pressed={item.symbol === symbol}
                onClick={() => setSymbol(item.symbol)}
              >
                <span className="share-name">{item.name}</span>
                <span className="share-price">
                  <RollingNumber text={formatNumber(market.prices[item.symbol])} />
                </span>
                <span className="share-sector">
                  {item.sector}
                  {owned && `, you own ${owned}`}
                </span>
                <Change percent={move} />
              </button>
            )
          })}
          <TradeHistory trades={portfolio.trades} />
        </div>

        <section className="lead" aria-label="News and chart">
          <LeadStory round={round} />
          <div className="chart-title">
            <h2>{stock.name}</h2>
            <p>
              <RollingNumber text={formatRupees(price)} /> <Change percent={change} />
            </p>
          </div>
          <div className="chart-space">
            <PriceChart
              values={history[symbol]}
              newsTicks={market.news.map((item) => item.tick)}
              label={`${stock.name} has changed by ${formatPercent(change)} since the start`}
            />
          </div>
          <p className="chart-foot">
            <span>Opening price {formatRupees(stock.startingPrice)}</span>
            <span>
              Tick {market.tick} of {ROUND_LENGTH}
            </span>
          </p>
        </section>

        <section className="order" aria-label="Your money and trades">
          <h2>Your money</h2>
          <Money round={round} />
          <OrderForm
            key={symbol}
            symbol={symbol}
            name={stock.name}
            price={price}
            holding={portfolio.holdings[symbol]}
            round={round}
          />
        </section>
      </div>
    </main>
  )
}

// An arrow as well as a colour, so it can be read without seeing red and green.
function Change({ percent }: { percent: number }) {
  const text = formatPercent(Math.abs(percent))
  if (text === '0.00%') return <span className="change">{text}</span>
  const up = percent > 0
  return (
    <span className={`change ${up ? 'gain' : 'loss'}`}>
      <span aria-label={up ? 'up' : 'down'}>{up ? '▲' : '▼'}</span> {text}
    </span>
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
function LeadStory({ round }: { round: RoundControls }) {
  const { game, crash, over } = round
  const latest = game.market.news[0]
  let tick = 0
  let size = 'small'
  let headline = 'Trading is open and the wires are quiet'

  if (over) {
    tick = ROUND_LENGTH
    size = 'medium'
    headline = 'The closing bell rings'
  } else if (crash && crash.tick >= (latest?.tick ?? 0)) {
    tick = crash.tick
    size = 'huge'
    headline = `Market crashes ${Math.round(crash.percent)}%`
  } else if (latest) {
    tick = latest.tick
    headline = latest.headline
    const impact = Math.abs(latest.impactPercent)
    if (impact >= 5) size = 'large'
    else if (impact >= 3) size = 'medium'
  }

  return (
    <div className="story" aria-live="polite">
      <p className="story-label">
        {over ? 'Round over' : tick > 0 ? `Simulated news, tick ${tick}` : 'Simulated news'}
      </p>
      {/* A new key makes a new heading, which plays the printing animation again. */}
      <p key={`${tick} ${headline}`} className={`story-headline ${size}`}>
        {headline}
      </p>
    </div>
  )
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
      <div className="money-goal">
        <dt>Goal</dt>
        <dd>
          {getGoal(round.game) ?? 'Revealed with the market'}
          <span>
            Counts once half your money has been in shares for {INVESTED_TICKS} ticks. So far:{' '}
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
  round: RoundControls
}

function OrderForm({ symbol, name, price, holding, round }: OrderFormProps) {
  const [text, setText] = useState('10')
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
          </>
        ) : (
          'You own no shares'
        )}
      </p>
      <label htmlFor="quantity">Number of shares</label>
      <input
        id="quantity"
        inputMode="numeric"
        autoComplete="off"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <p className="order-cost">
        {formatRupees(value)} plus a {formatRupees(value ? getFee(quantity, price) : 0)} fee
      </p>
      <div className="order-buttons">
        <button type="button" disabled={round.over} onClick={() => round.placeTrade('buy', symbol, quantity)}>
          Buy
        </button>
        <button type="button" disabled={round.over} onClick={() => round.placeTrade('sell', symbol, quantity)}>
          Sell
        </button>
      </div>
      <p className="order-message" role="status">
        {round.message}
      </p>
    </form>
  )
}
