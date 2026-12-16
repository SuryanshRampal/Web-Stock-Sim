// Every buy, sell and dividend in this round, newest first.

import { dateOfDay } from '../engine/calendar.ts'
import { formatNumber } from '../engine/format.ts'
import type { Portfolio } from '../engine/portfolio.ts'
import './TradeHistory.css'

const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })

// "firstDay" is the day the round started, which turns a tick into a date.
export function TradeHistory({ portfolio, firstDay }: { portfolio: Portfolio; firstDay: number }) {
  const entries = [
    // A dividend arrives before anyone can trade that day, so it comes first.
    ...portfolio.dividends.map(({ tick, symbol, quantity, rupees }) => ({
      tick, what: `Dividend from ${symbol}`, amount: quantity * rupees, each: `${formatNumber(rupees)} a share`,
    })),
    ...portfolio.trades.map(({ tick, type, symbol, quantity, price }) => ({
      tick, what: `${type === 'buy' ? 'Bought' : 'Sold'} ${quantity} ${symbol}`, amount: quantity * price, each: `at ${formatNumber(price)}`,
    })),
  ].sort((a, b) => a.tick - b.tick)
  return (
    <section className="trades" aria-labelledby="trades-title">
      <h2 id="trades-title">Your trades and dividends</h2>
      {entries.length === 0 ? (
        <p className="trades-empty">Nothing yet. Each buy, sell and dividend will be listed here.</p>
      ) : (
        // tabIndex lets the keyboard scroll the list.
        <div className="trades-scroll" tabIndex={0} role="region" aria-label="List of trades and dividends">
          <ol reversed>
            {entries
              // Entries are only ever added at the end, so the position is a safe key.
              .map(({ tick, what, amount, each }, i) => (
                <li key={i}>
                  <span>{what}</span>
                  <span>{formatNumber(amount)}</span>
                  <small>{shortDate.format(dateOfDay(firstDay + tick))}</small>
                  <small>{each}</small>
                </li>
              ))
              .reverse()}
          </ol>
        </div>
      )}
    </section>
  )
}
