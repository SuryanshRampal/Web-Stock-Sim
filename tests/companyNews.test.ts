// Checks the events and news on a company's page.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { allNews, comingEvents, pastEvents, pastNews, resultsHeadline } from '../src/engine/companyNews.ts'
import { FIRST_START } from '../src/engine/today.ts'
import { createWorld, nextDay } from '../src/engine/world.ts'

test('a results headline says what happened, compared with last year and the forecast', () => {
  const headline = (profit: number, yearAgo: number, forecast: number) => resultsHeadline('X', profit, yearAgo, forecast)
  assert.equal(headline(120, 100, 100), 'X’s profit rises 20% and beats forecasts')
  assert.equal(headline(120, 100, 130), 'X’s profit rises 20% but misses forecasts')
  assert.equal(headline(80, 100, 100), 'X’s profit falls 20% and misses forecasts')
  assert.equal(headline(80, 100, 70), 'X’s profit falls 20% but beats forecasts')
  assert.equal(headline(120, 100, 120), 'X’s profit rises 20%, as expected')
  assert.equal(headline(100, 100, 100), 'X’s profit stays flat, as expected')
  assert.equal(headline(100, 100, 90), 'X’s profit stays flat and beats forecasts')
  assert.equal(headline(-5, 100, 90), 'X makes a loss for the quarter')
  assert.equal(headline(50, -10, 40), 'X is back in profit')
})

test('events and news never come from the future', () => {
  for (let seed = 0; seed < 40; seed++) {
    let world = createWorld(seed)
    for (let i = 0; i < 100; i++) world = nextDay(world)
    const today = world.market.index.length - 1
    for (const { symbol } of world.now.companies) {
      const news = pastNews(world, symbol, 12)
      assert.ok(news.length >= 8 && news.length <= 12) // calm games have fewer stories
      for (const item of [...news, ...pastEvents(world, symbol)]) assert.ok(item.day <= today)
      for (const event of comingEvents(world, symbol)) assert.ok(event.day > today)
      news.forEach((story, i) => assert.ok(i === 0 || story.day <= news[i - 1].day, 'newest first'))
    }
  }
})

test('the trading desk’s news is in order, and a later day never changes older stories', () => {
  for (let game = 0; game < 20; game++) {
    // Stop one day after results, when every reaction up to then is known.
    const early = allNews(game, FIRST_START + 63)
    const late = allNews(game, FIRST_START + 124)
    assert.deepEqual(late.filter((story) => story.day <= FIRST_START + 63), early)
    late.forEach((story, i) => {
      assert.ok(story.day <= FIRST_START + 124)
      assert.ok(i === 0 || story.day <= late[i - 1].day, 'newest first')
      // Only that evening's results and rate changes are still waiting for a reaction.
      if (story.reaction === null && !story.isDividend) assert.equal(story.day, FIRST_START + 124)
    })
    const results = late.filter((story) => story.isResult && story.day > FIRST_START)
    assert.equal(results.length, 16) // eight companies, two quarters
  }
})
