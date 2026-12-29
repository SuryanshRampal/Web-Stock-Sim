// Checks the reasons given for each share's move.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stocks } from '../src/data/stocks.ts'
import { ROUND_LENGTH } from '../src/engine/market.ts'
import { createPortfolio, placeOrder } from '../src/engine/portfolio.ts'
import { FIRST_GAME, FIRST_START, worldOn } from '../src/engine/today.ts'
import { sharesTraded, whyItMoved } from '../src/engine/whyMoved.ts'

const games = [FIRST_GAME, ...Array.from({ length: 24 }, (_, i) => 1001 + i)]
const starts = [FIRST_START, FIRST_START + 37] // on a results evening, and in the middle of a quarter
const rounds = games.flatMap((game) => starts.map((from) => ({ game, from, to: from + ROUND_LENGTH })))
const movesIn = ({ game, from, to }: (typeof rounds)[number]) =>
  stocks.map(({ symbol }) => whyItMoved(worldOn(game, to), symbol, from, to))

test('the parts always add up to the real move', () => {
  for (const round of rounds) {
    const { shares } = worldOn(round.game, round.to).market
    for (const { symbol, total, parts } of movesIn(round)) {
      const { prices } = shares.find((share) => share.symbol === symbol)!
      assert.ok(Math.abs(total - (prices[round.to] / prices[round.from] - 1) * 100) < 0.051)
      const added = parts.reduce((sum, { percent }) => sum + percent, 0)
      assert.ok(Math.abs(added - total) < 0.001, `${round.game} ${symbol}: ${added} is not ${total}`)
    }
  }
})

test('every sentence is complete', () => {
  for (const round of rounds) {
    for (const { symbol, parts, meaning } of movesIn(round)) {
      const text = [meaning, ...parts.map(({ note }) => note)].join(' ')
      assert.doesNotMatch(text, /NaN|undefined|null|Infinity|₹-|-\d/, `${round.game} ${symbol}: ${text}`)
    }
  }
})

test('only the two energy companies have a part for oil', () => {
  for (const { symbol, parts } of movesIn(rounds[0])) {
    const hasOil = parts.some(({ cause }) => cause === 'oil')
    assert.equal(hasOil, symbol === 'RELIANZ' || symbol === 'ONGS', symbol)
  }
})

test('later days never change the news that a move is blamed on', () => {
  // The beta may change a little, because it always uses the newest year.
  const { from, to } = rounds[0]
  const newsIn = (day: number) => stocks.map(({ symbol }) => {
    const { note } = whyItMoved(worldOn(FIRST_GAME, day), symbol, from, to).parts.find(({ cause }) => cause === 'news')!
    return note.split('”')[0]
  })
  assert.deepEqual(newsIn(to + 10), newsIn(to))
})

test('a share counts as owned even if it was sold again', () => {
  const order = { tick: 1, symbol: 'CYPLA', quantity: 5, price: 100 }
  const bought = placeOrder(createPortfolio(), { ...order, type: 'buy' })
  assert.ok(bought.ok)
  const sold = placeOrder(bought.portfolio, { ...order, type: 'sell' })
  assert.ok(sold.ok)
  assert.deepEqual(sharesTraded(sold.portfolio), ['CYPLA'])
  assert.deepEqual(sharesTraded(createPortfolio()), [])
})
