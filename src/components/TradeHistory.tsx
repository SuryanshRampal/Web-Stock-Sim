// Every buy and sell in this round, newest first.

import { dateOfDay } from '../engine/calendar.ts'
import { formatNumber } from '../engine/format.ts'
import type { Trade } from '../engine/portfolio.ts'
import './TradeHistory.css'

const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })

// "firstDay" is the day the round started, which turns a trade's tick into a date.
export function TradeHistory({ trades, firstDay }: { trades: Trade[]; firstDay: number }) {
  return (
    <section className="trades" aria-labelledby="trades-title">
      <h2 id="trades-title">Your trades</h2>
      {trades.length === 0 ? (
        <p className="trades-empty">Nothing yet. Each buy and sell will be listed here.</p>
      ) : (
        // tabIndex lets the keyboard scroll the list.
        <div className="trades-scroll" tabIndex={0} role="region" aria-label="List of trades">
          <ol reversed>
            {trades
              // Trades are only ever added at the end, so the position is a safe key.
              .map((trade, i) => (
                <li key={i}>
                  <span>
                    {trade.type === 'buy' ? 'Bought' : 'Sold'} {trade.quantity} {trade.symbol}
                  </span>
                  <span>{formatNumber(trade.quantity * trade.price)}</span>
                  <small>{shortDate.format(dateOfDay(firstDay + trade.tick))}</small>
                  <small>at {formatNumber(trade.price)}</small>
                </li>
              ))
              .reverse()}
          </ol>
        </div>
      )}
    </section>
  )
}
