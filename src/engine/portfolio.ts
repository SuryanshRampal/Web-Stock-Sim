// The user's money and shares, and all the trading rules.

import { formatRupees } from './format.ts'

export const STARTING_CASH = 1000000
export const FEE_PERCENT = 0.1 // charged on every buy and every sell

export interface Holding {
  quantity: number
  averagePrice: number // the average price paid per share, without fees
}

export interface Trade {
  tick: number
  type: 'buy' | 'sell'
  symbol: string
  quantity: number
  price: number
  fee: number
}

// Money a company paid the user for owning its shares.
export interface Dividend {
  tick: number
  symbol: string
  quantity: number // shares owned at the time
  rupees: number // for each share
}

export interface Portfolio {
  cash: number
  holdings: Record<string, Holding> // symbol -> shares owned
  trades: Trade[] // oldest first
  dividends: Dividend[] // oldest first
}

// What the user is asking for. The fee is worked out here, not by the caller.
export type Order = Omit<Trade, 'fee'>

// A trade either works and gives a new portfolio, or fails with a message to show.
export type TradeResult =
  | { ok: true; portfolio: Portfolio }
  | { ok: false; message: string }

export function createPortfolio(): Portfolio {
  return { cash: STARTING_CASH, holdings: {}, trades: [], dividends: [] }
}

export function getFee(quantity: number, price: number): number {
  return (quantity * price * FEE_PERCENT) / 100
}

// Every check runs before anything changes, so a failed trade changes nothing.
export function placeOrder(portfolio: Portfolio, order: Order): TradeResult {
  if (!Number.isSafeInteger(order.quantity)) return fail('Please enter a valid whole number.')
  if (order.quantity <= 0) return fail('Quantity must be more than zero.')
  return order.type === 'buy' ? buy(portfolio, order) : sell(portfolio, order)
}

function buy(portfolio: Portfolio, order: Order): TradeResult {
  const { symbol, quantity, price } = order
  const fee = getFee(quantity, price)
  const cost = quantity * price + fee
  if (cost > portfolio.cash) {
    return fail(
      `Not enough cash. You need ${formatRupees(cost)} but have ${formatRupees(portfolio.cash)}.`,
    )
  }

  // Buying more of the same stock blends the old and new prices.
  const old = portfolio.holdings[symbol] ?? { quantity: 0, averagePrice: 0 }
  const newQuantity = old.quantity + quantity
  const averagePrice = (old.quantity * old.averagePrice + quantity * price) / newQuantity

  return {
    ok: true,
    portfolio: {
      ...portfolio,
      cash: portfolio.cash - cost,
      holdings: { ...portfolio.holdings, [symbol]: { quantity: newQuantity, averagePrice } },
      trades: [...portfolio.trades, { ...order, fee }],
    },
  }
}

function sell(portfolio: Portfolio, order: Order): TradeResult {
  const { symbol, quantity, price } = order
  const old = portfolio.holdings[symbol]
  if (!old) return fail(`You don't own any ${symbol} shares.`)
  if (quantity > old.quantity) return fail(`You only own ${old.quantity} ${symbol} share(s).`)

  // Selling keeps the average price. A stock with no shares left is removed.
  const holdings = { ...portfolio.holdings }
  if (quantity === old.quantity) delete holdings[symbol]
  else holdings[symbol] = { ...old, quantity: old.quantity - quantity }

  const fee = getFee(quantity, price)
  return {
    ok: true,
    portfolio: {
      ...portfolio,
      cash: portfolio.cash + quantity * price - fee,
      holdings,
      trades: [...portfolio.trades, { ...order, fee }],
    },
  }
}

// Adds today's dividends to the cash. "paid" is symbol -> rupees for each share.
export function receiveDividends(portfolio: Portfolio, tick: number, paid: Record<string, number>): Portfolio {
  const received = Object.entries(paid)
    .filter(([symbol]) => portfolio.holdings[symbol])
    .map(([symbol, rupees]): Dividend => ({ tick, symbol, quantity: portfolio.holdings[symbol].quantity, rupees }))
  if (received.length === 0) return portfolio
  return { ...portfolio, cash: portfolio.cash + addUp(received), dividends: [...portfolio.dividends, ...received] }
}

const addUp = (dividends: Dividend[]) => dividends.reduce((total, { quantity, rupees }) => total + quantity * rupees, 0)

// The dividends received in the round so far, from one company or from all of them.
export const getDividends = ({ dividends }: Portfolio, symbol?: string) =>
  addUp(dividends.filter((dividend) => symbol === undefined || dividend.symbol === symbol))

function fail(message: string): TradeResult {
  return { ok: false, message }
}

// Cash plus what all the shares are worth now.
export function getTotalValue(portfolio: Portfolio, prices: Record<string, number>): number {
  let total = portfolio.cash
  for (const [symbol, holding] of Object.entries(portfolio.holdings)) {
    total += holding.quantity * prices[symbol]
  }
  return total
}

// Profit or loss on one holding, before fees.
export function getHoldingProfit(holding: Holding, price: number): number {
  return holding.quantity * price - holding.quantity * holding.averagePrice
}

export function getFeesPaid(portfolio: Portfolio): number {
  return portfolio.trades.reduce((total, trade) => total + trade.fee, 0)
}
