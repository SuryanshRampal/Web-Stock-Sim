// Turns a round into text for saving, and back again.
//
// A save could be broken, edited, or from an older version of the game. So
// everything is checked first, and a save with any problem is refused whole.

import { stocks } from '../data/stocks.ts'
import { ROUND_LENGTH } from './market.ts'
import type { Round } from './round.ts'
import { FIRST_START, lastClosedDay, openingOn } from './today.ts'

// Raise this whenever the shape of a saved round changes.
const VERSION = 2

// The text is scrambled so that a glance at the browser's storage doesn't give
// away a secret market. It is not real protection: anyone determined can undo it.
export function encodeRound(round: Round): string {
  return btoa(encodeURIComponent(JSON.stringify({ version: VERSION, round })))
}

// Returns null if there is anything wrong with the save.
export function decodeRound(text: string): Round | null {
  try {
    const save: unknown = JSON.parse(decodeURIComponent(atob(text)))
    if (!isObject(save) || save.version !== VERSION) return null

    return isRound(save.round) ? save.round : null
  } catch {
    return null // not even readable
  }
}

// ---------- Checks ----------
// "value is Round" tells TypeScript that a value which passes is safe to use.

type Fields = Record<string, unknown>

const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

const isWhole = (value: unknown, min: number, max = Number.MAX_SAFE_INTEGER) =>
  Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max

const isList = <T>(value: unknown, check: (item: unknown) => item is T): value is T[] =>
  Array.isArray(value) && value.every(check)

const isSymbol = (value: unknown) => stocks.some((stock) => stock.symbol === value)

const isMarketName = (value: unknown): value is string =>
  ['Bull Market', 'Bear Market', 'Sideways', 'Crash'].includes(value as string)

function isRound(value: unknown): value is Round {
  if (!isObject(value) || !isObject(value.game)) return false
  const { game, history, crash } = value
  const { mode, market, portfolio, practiceMarkets, record } = game as Fields
  if (!isObject(market) || !isWhole(market.tick, 0, ROUND_LENGTH)) return false
  const tick = market.tick as number

  // One number for the start and one for every tick since.
  const isTimeline = (list: unknown) => isList(list, isNumber) && list.length === tick + 1

  return (
    (mode === 'practice' || mode === 'challenge') &&
    isMarket(market, tick) &&
    isPortfolio(portfolio, tick) &&
    isList(practiceMarkets, isMarketName) &&
    practiceMarkets.length > 0 === (mode === 'practice') &&
    isObject(record) &&
    isTimeline(record.you) &&
    isTimeline(record.hold) &&
    isWhole(record.investedTicks, 0, tick) &&
    isObject(history) &&
    stocks.every((stock) => isTimeline(history[stock.symbol])) &&
    (crash === null ||
      (isObject(crash) && isWhole(crash.tick, 1, tick) && isNumber(crash.percent)))
  )
}

function isMarket(market: Fields, tick: number): boolean {
  const { opening, prices, news, randomState, scenario } = market
  const isNews = (item: unknown): item is Fields =>
    isObject(item) &&
    isWhole(item.tick, 0, tick) &&
    typeof item.headline === 'string' &&
    isNumber(item.impactPercent)

  return (
    isOpening(opening) &&
    isObject(prices) &&
    stocks.every(({ symbol }) => isNumber(prices[symbol]) && prices[symbol] >= 1) &&
    isList(news, isNews) &&
    isNumber(randomState) &&
    isScenario(scenario)
  )
}

// If the starting prices have changed since, the saved round no longer makes sense.
function isOpening(opening: unknown): boolean {
  if (!isObject(opening) || !isWhole(opening.day, FIRST_START, lastClosedDay())) return false
  const { day, prices } = opening
  const expected = openingOn(day as number).prices
  return isObject(prices) && stocks.every(({ symbol }) => prices[symbol] === expected[symbol])
}

function isScenario(scenario: unknown): boolean {
  if (!isObject(scenario)) return false
  if (scenario.name === 'Crash') {
    const { ticksUntilCrash } = scenario
    return ticksUntilCrash === null || isWhole(ticksUntilCrash, 0, ROUND_LENGTH)
  }
  if (scenario.name === 'Realistic') {
    const { hidden, ticksLeft, history } = scenario
    return (
      isObject(hidden) &&
      isMarketName(hidden.name) &&
      isScenario(hidden) &&
      isWhole(ticksLeft, 0, ROUND_LENGTH) &&
      isList(history, isMarketName) &&
      history.length > 0
    )
  }
  return isMarketName(scenario.name)
}

function isPortfolio(portfolio: unknown, tick: number): boolean {
  if (!isObject(portfolio) || !isObject(portfolio.holdings)) return false
  const isPositive = (value: unknown) => isNumber(value) && value > 0
  const isTrade = (trade: unknown): trade is Fields =>
    isObject(trade) &&
    isWhole(trade.tick, 0, tick) &&
    (trade.type === 'buy' || trade.type === 'sell') &&
    isSymbol(trade.symbol) &&
    isWhole(trade.quantity, 1) &&
    isPositive(trade.price) &&
    isNumber(trade.fee) &&
    trade.fee >= 0

  return (
    isNumber(portfolio.cash) &&
    portfolio.cash >= 0 &&
    isList(portfolio.trades, isTrade) &&
    Object.entries(portfolio.holdings).every(
      ([symbol, holding]) =>
        isSymbol(symbol) &&
        isObject(holding) &&
        isWhole(holding.quantity, 1) &&
        isPositive(holding.averagePrice),
    )
  )
}
