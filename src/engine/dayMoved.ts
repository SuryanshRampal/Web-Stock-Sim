// What happened to a share on one day with news: the headlines, what moved the price, and
// what to learn from it. The marks under the chart on a company's page open these.

import { pastNews, shortName, type Story } from './companyNews.ts'
import { announcedPayments } from './dividends.ts'
import { formatRupees } from './format.ts'
import { explainResult } from './resultReasons.ts'
import { BIG_MOVE, judge, reactionDay, whyItMoved, type Part } from './whyMoved.ts'
import type { World } from './world.ts'

export interface DayMove {
  headlines: string[]
  total: number // percent
  parts: Part[] // they add up to the total
  meaning: string
}

const companyIn = (world: World, symbol: string) => world.now.companies.findIndex((company) => company.symbol === symbol)

// Every day when news or a dividend reached the price, oldest first.
export function daysWithNews(world: World, symbol: string): number[] {
  const today = world.market.index.length - 1
  const company = world.now.companies[companyIn(world, symbol)]
  const days = [...pastNews(world, symbol, Infinity).map(reactionDay), ...announcedPayments(company).map(({ day }) => day)]
  return [...new Set(days)].filter((day) => day > 0 && day <= today).sort((a, b) => a - b)
}

export function explainDay(world: World, symbol: string, day: number): DayMove {
  const position = companyIn(world, symbol)
  const company = world.now.companies[position]
  const share = world.market.shares[position]
  const stories = pastNews(world, symbol, Infinity).filter((story) => reactionDay(story) === day)
  const own = stories.filter(({ about }) => about !== 'market')
  const dividend = announcedPayments(company).find((payment) => payment.day === day)

  const { total, parts } = whyItMoved(world, symbol, day - 1, day)
  const sizeOf = (cause: Part['cause']) => parts.find((part) => part.cause === cause)?.percent ?? 0
  // On a day with news about the company, everything that is left counts as that news.
  const fromNews = Math.round((sizeOf('news') + sizeOf('none')) * 10) / 10 || 0
  const shown = parts.flatMap((part): Part[] => {
    if (part.cause === 'market') return [part]
    if (part.cause === 'news') return own.length > 0 ? [{ ...part, percent: fromNews }] : []
    if (part.cause === 'none' && own.length > 0) return []
    return part.percent === 0 ? [] : [part]
  })

  const paid = dividend && `${shortName(company)} pays a dividend of ${formatRupees(dividend.rupees)} a share`
  const results = own.find(({ isResult }) => isResult)
  return {
    // News about the company comes first.
    headlines: [...own.map(({ headline }) => headline), ...(paid ? [paid] : []), ...stories.filter((story) => !own.includes(story)).map(({ headline }) => headline)],
    total,
    parts: shown,
    meaning: own.length > 0
      ? explainNews(own, fromNews, sizeOf('market'), results && {
          looks: judge(company, share.forecasts, results.day), reason: explainResult(company, share, results.day, fromNews > 0),
        })
      : paid
        ? explainDividend(sizeOf('dividend'), sizeOf('none'))
        : explainMarketDay(shortName(company), total, sizeOf('market')),
  }
}

function explainNews(stories: Story[], fromNews: number, fromMarket: number, result?: { looks: 'good' | 'bad'; reason: string }): string {
  if (Math.abs(fromMarket) > Math.abs(fromNews) && Math.abs(fromMarket) >= 1) {
    return 'The whole market moved this price more than the news did. Always check what other shares did that day.'
  }
  if (Math.abs(fromNews) < BIG_MOVE) return 'The price hardly reacted. A headline can sound big and still not change what people think a share is worth.'
  const rose = fromNews > 0
  if (result?.looks === 'good' && !rose) return `${result.reason} A good profit isn’t always enough to lift a price.`
  if (result?.looks === 'bad' && rose) return `${result.reason} A poor profit doesn’t always pull a price down.`
  if (result) {
    return `${result.reason} The report came out after the market had shut, so nobody could ${rose ? 'buy' : 'sell'} before the price changed.`
  }
  if (stories.some(({ about }) => about === 'sector')) return 'This news was about every medicine company, so the others moved too.'
  return 'Nobody saw this coming, so the price moved at once. By the time you read news like this, the price already includes it.'
}

function explainDividend(fromDividend: number, unexplained: number): string {
  const start = 'The company paid out cash, so each share is worth that much less. Owners didn’t lose it, because the money went to them.'
  const isMostlyOther = Math.abs(unexplained) >= BIG_MOVE && Math.abs(unexplained) > Math.abs(fromDividend)
  return isMostlyOther ? `${start} Most of this day’s move wasn’t about the dividend, and it has no clear reason.` : start
}

function explainMarketDay(name: string, total: number, fromMarket: number): string {
  if (total * fromMarket < 0) return `This was about the whole market, but ${name} went the other way that day. Not every share follows.`
  return `This was about the whole market, not only ${name}. Most shares moved that day.`
}
