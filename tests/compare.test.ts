// Checks the page that puts two companies side by side.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stocks } from '../src/data/stocks.ts'
import { compareTwo, daysTogether } from '../src/engine/compare.ts'
import { shareRatios } from '../src/engine/shareRatios.ts'
import { FIRST_GAME, worldOn } from '../src/engine/today.ts'

const pairs = stocks.flatMap((a, i) => stocks.slice(i + 1).map((b) => [a.symbol, b.symbol]))
const games = [FIRST_GAME, 1001, 1002, 1003, 1004, 1005]

test('all 28 pairs get six complete answers, in many games', () => {
  assert.equal(pairs.length, 28)
  for (const game of games) {
    const world = worldOn(game, 866)
    for (const [a, b] of pairs) {
      const { questions, worth } = compareTwo(world, a, b)
      assert.equal(questions.length, 6)
      assert.equal(worth[0].length, worth[1].length)
      assert.equal(worth[0][0], 100)
      for (const { answers, meaning } of questions) {
        const text = [...answers.flatMap(({ value, note }) => [value, note]), meaning].join(' ')
        assert.doesNotMatch(text, /NaN|undefined|null|Infinity|₹-/, `${game} ${a} ${b}: ${text}`)
      }
    }
  }
})

test('swapping the two companies swaps the numbers, and says the same thing', () => {
  const world = worldOn(FIRST_GAME, 866)
  const kindOf = (symbol: string) => world.now.companies.find((company) => company.symbol === symbol)!.kind
  for (const [a, b] of pairs) {
    const one = compareTwo(world, a, b).questions
    const two = compareTwo(world, b, a).questions
    one.forEach((question, i) => {
      if (question.id === 'both') assert.deepEqual(question, two[i])
      else assert.deepEqual(question.answers, [two[i].answers[1], two[i].answers[0]])
      // Across two kinds of business, the sentence names them in the order they are shown.
      if (kindOf(a) === kindOf(b)) assert.equal(question.meaning, two[i].meaning)
    })
  }
})

test('the page shows the same numbers as the companies’ own pages', () => {
  const world = worldOn(FIRST_GAME, 866)
  for (const [a, b] of pairs) {
    const pay = compareTwo(world, a, b).questions.find(({ id }) => id === 'pay')!
    ;[a, b].forEach((symbol, i) => {
      assert.equal(pay.answers[i].value, `₹${shareRatios(world, symbol).priceToEarnings!.toFixed(1)}`)
    })
  }
})

test('only two companies in the same business are judged by the same price', () => {
  const world = worldOn(FIRST_GAME, 866)
  const pay = (a: string, b: string) => compareTwo(world, a, b).questions.find(({ id }) => id === 'pay')!.meaning
  assert.doesNotMatch(pay('HDBCBANK', 'ICIDIBANK'), /own kind/)
  assert.match(pay('HDBCBANK', 'TRCS'), /own kind/)
})

test('days together are counted correctly', () => {
  assert.equal(daysTogether([1, 2, 3, 2, 3], [5, 6, 7, 6, 7]), 100)
  assert.equal(daysTogether([1, 2, 3, 2, 3], [5, 4, 3, 4, 3]), 0)
  assert.equal(daysTogether([1, 2, 3, 2, 3], [5, 6, 7, 8, 7]), 50)
})
