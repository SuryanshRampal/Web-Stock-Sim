// One round of the game: the market and the portfolio together.
// The screens only need to call the functions in this file.

import { createMarket, isRoundOver, isShutForResults, ROUND_LENGTH, tickMarket, type Market } from './market.ts'
import {
  createPortfolio, getFeesPaid, getTotalValue, placeOrder, receiveDividends, STARTING_CASH, type Portfolio,
} from './portfolio.ts'
import { stocks } from '../data/stocks.ts'

// To be graded, at least half of the money must be in shares for half the round.
// Otherwise someone who never trades would beat every falling market.
export const INVESTED_SHARE = 0.5
export const INVESTED_TICKS = ROUND_LENGTH / 2

// What happened on every day so far, for the report card.
export interface GameRecord {
  you: number[] // the user's return in percent, starting with 0
  hold: number[] // the same for buy and hold
  holdDividends: number // the part of its return that came from dividends
  investedTicks: number // days with at least half of the money in shares
}

export interface Game {
  market: Market
  portfolio: Portfolio
  record: GameRecord
}

export type GameTradeResult = { ok: true; game: Game } | { ok: false; message: string }

// Picks a game that nobody has seen. The number decides everything that happens in it.
export const newGameNumber = () => Math.floor(Math.random() * 2 ** 31)

export function startGame(gameNumber: number, start?: number): Game {
  return {
    market: createMarket(gameNumber, start),
    portfolio: createPortfolio(),
    record: { you: [0], hold: [0], holdDividends: 0, investedTicks: 0 },
  }
}

export function tickGame(game: Game): Game {
  const market = tickMarket(game.market)
  if (market === game.market) return game // the round is over

  const { record } = game
  // Dividends go to whoever owned the shares before today.
  const portfolio = receiveDividends(game.portfolio, market.tick, market.dividends)
  const holdDividends = record.holdDividends +
    averageOfStocks((symbol) => (market.dividends[symbol] ?? 0) / market.opening.prices[symbol])
  const total = getTotalValue(portfolio, market.prices)
  const inShares = (total - portfolio.cash) / total
  return {
    market,
    portfolio,
    record: {
      you: [...record.you, (total / STARTING_CASH - 1) * 100],
      hold: [...record.hold, getHoldReturn(market) + holdDividends],
      holdDividends,
      investedTicks: record.investedTicks + (inShares >= INVESTED_SHARE ? 1 : 0),
    },
  }
}

// Buy and hold: the same cash split equally across every stock at the start and never
// traded. Its return is the average change of all the stocks. Its dividends stay in cash.
const getHoldReturn = ({ prices, opening }: Market) =>
  averageOfStocks((symbol) => prices[symbol] / opening.prices[symbol] - 1)

// In percent.
const averageOfStocks = (amount: (symbol: string) => number) =>
  (stocks.reduce((total, { symbol }) => total + amount(symbol), 0) / stocks.length) * 100

// Buys or sells at the current price.
export function trade(game: Game, type: 'buy' | 'sell', symbol: string, quantity: number): GameTradeResult {
  const { market, portfolio } = game
  if (isRoundOver(market)) {
    return { ok: false, message: 'The round is over. Start a new one to play again.' }
  }
  if (isShutForResults(market)) {
    return { ok: false, message: 'The market has shut for the day. Open the next day to trade.' }
  }
  const price = market.prices[symbol]
  if (price === undefined) return { ok: false, message: 'Please select a stock first.' }

  const result = placeOrder(portfolio, { tick: market.tick, type, symbol, quantity, price })
  if (!result.ok) return result
  return { ok: true, game: { ...game, portfolio: result.portfolio } }
}

// How the user is doing. Fees are already taken out of the profit.
export function getResult(game: Game) {
  const totalValue = getTotalValue(game.portfolio, game.market.prices)
  const profit = totalValue - STARTING_CASH
  return {
    totalValue,
    profit,
    returnPercent: (profit / STARTING_CASH) * 100,
    feesPaid: getFeesPaid(game.portfolio),
  }
}
