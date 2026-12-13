// Prices and news for the companies that don't have accounts yet. They follow the same
// market as the others, plus the ups and downs of their sector and of the share itself.
//
// This is a stand-in. Once a company has real accounts, shareMarket.ts takes over, as it
// has for the banks and IT companies, and prices have better reasons to move.

import { events, type NewsEvent } from '../data/events.ts'
import { nextRandom, randomBetween, randomWhole, wobble, type RandomSource } from './random.ts'

const NEWS_CHANCE = 0.03 // per day, so about four stories in a six-month round
const REST = 180 // days before the same story can come round again
const CALMING = 1 / 300 // moods fade so slowly that a fall is no promise of a rise

export interface SimpleStory {
  day: number
  event: NewsEvent
  impact: number // percent
}

// Turns a name into a number, so the same company in the same game always moves the same way.
const seedFrom = (name: string, game: number) =>
  [...name].reduce((seed, letter) => (Math.imul(seed, 31) + letter.charCodeAt(0)) | 0, game ^ 0x3c6ef372)

// Every story up to a day, oldest first. A later day only ever adds stories to the end.
export function simpleNews(game: number, lastDay: number): SimpleStory[] {
  const random: RandomSource = { randomState: seedFrom('news', game) }
  const stories: SimpleStory[] = []
  for (let day = 1; day <= lastDay; day++) {
    if (nextRandom(random) >= NEWS_CHANCE) continue
    const event = events[randomWhole(random, 0, events.length - 1)]
    const impact = event.impactPercent * randomBetween(random, 0.6, 1.3)
    if (stories.some((story) => story.event === event && day - story.day < REST)) continue
    stories.push({ day, event, impact })
  }
  return stories
}

// One number for each day. It wanders, jumps when there is news, and slowly drifts back.
function wanderingMood(seed: number, days: number, size: number, news: SimpleStory[]): number[] {
  const random: RandomSource = { randomState: seed }
  const jumps = new Map(news.map((story) => [story.day, Math.log(1 + story.impact / 100)]))
  const mood = [0]
  for (let day = 1; day < days; day++) {
    mood.push(mood[day - 1] * (1 - CALMING) + wobble(random, size) + (jumps.get(day) ?? 0))
  }
  return mood
}

// "index" is the whole market's level, one for each day. The price is exactly
// "knownPrice" on "knownDay", and the rest of the history is built around that.
export function simpleHistory(
  stock: { symbol: string; sector: string; beta: number }, game: number, index: number[],
  knownDay: number, knownPrice: number,
): number[] {
  const news = simpleNews(game, index.length - 1)
  const sectorNews = news.filter(({ event }) => event.type === 'sector' && event.sector === stock.sector)
  const ownNews = news.filter(({ event }) => event.type === 'company' && event.symbol === stock.symbol)
  const sector = wanderingMood(seedFrom(stock.sector, game), index.length, 0.0055, sectorNews)
  const own = wanderingMood(seedFrom(stock.symbol, game), index.length, 0.008, ownNews)
  // A beta of 1.4 means the share moves 1.4% for every 1% the market moves.
  const level = index.map((value, day) => value ** stock.beta * Math.exp(sector[day] + own[day]))
  return level.map((value) => (value / level[knownDay]) * knownPrice)
}
