// Puts two companies side by side, as six questions in everyday words. It says what is
// different, but never which one to buy.

import { kindNames } from '../data/kindNames.ts'
import { DAYS_PER_YEAR } from './calendar.ts'
import { recentSurprises, shortName, SURPRISES_SHOWN } from './companyNews.ts'
import { getBiggestFall } from './report.ts'
import { otherCompanies, shareRatios } from './shareRatios.ts'
import type { World } from './world.ts'

export interface Answer {
  value: string
  note: string
}

export interface Question {
  id: 'growth' | 'fall' | 'pay' | 'earn' | 'surprise' | 'both'
  title: string
  answers: [Answer, Answer] // one for each company, except in the last question
  meaning: string
}

// Shares with nothing in common move the same way on about 50 days in 100. In our market,
// two companies in the same business usually do on about 65, and two others on about 58.
const OFTEN_TOGETHER = 62

const oneDigit = (value: number) => `₹${value.toFixed(1)}`

// Numbers less than 5% apart count as the same, because the difference could be chance.
const nearlySame = (a: number, b: number) => Math.abs(a - b) < 0.05 * Math.max(Math.abs(a), Math.abs(b))
const moreOrLess = (own: number, others: number) =>
  nearlySame(own, others) ? 'about the same as' : own > others ? 'more than' : 'less than'

// Everything the questions need to know about one company.
function look(world: World, symbol: string) {
  const position = world.now.companies.findIndex((company) => company.symbol === symbol)
  const company = world.now.companies[position]
  const share = world.market.shares[position]
  const year = share.prices.slice(-DAYS_PER_YEAR - 1)
  const surprises = recentSurprises(company, share.forecasts)
  return {
    name: shortName(company),
    kind: company.kind,
    others: otherCompanies(world, company.kind),
    facts: shareRatios(world, symbol),
    worth: year.map((price) => (price / year[0]) * 100), // what ₹100 became, day by day
    better: surprises.filter((item) => item === 'beat').length,
    worse: surprises.filter((item) => item === 'missed').length,
  }
}
type Side = ReturnType<typeof look>

const biggestFall = (worth: number[]) => getBiggestFall(worth.map((value) => value - 100))

// On how many days in 100 both shares went the same way.
export function daysTogether(a: number[], b: number[]): number {
  const moves = (values: number[]) => values.slice(1).map((value, i) => value - values[i])
  const movesOfB = moves(b)
  const together = moves(a).filter((move, i) => move * movesOfB[i] > 0).length
  return Math.round((together / movesOfB.length) * 100)
}

export function compareTwo(world: World, firstSymbol: string, secondSymbol: string) {
  const a = look(world, firstSymbol)
  const b = look(world, secondSymbol)
  return {
    worth: [a.worth, b.worth] as const,
    questions: [growth(a, b), fall(a, b), pay(a, b), earn(a, b), surprises(a, b), both(a, b)],
  }
}

function growth(a: Side, b: Side): Question {
  const [endA, endB] = [a.worth.at(-1)!, b.worth.at(-1)!]
  const best = endA > endB ? a : b
  const did = Math.max(endA, endB) < 100 ? 'lost less' : 'did better'
  return {
    id: 'growth',
    title: 'What did ₹100 become in a year?',
    answers: [{ value: `₹${endA.toFixed(2)}`, note: 'without dividends' }, { value: `₹${endB.toFixed(2)}`, note: 'without dividends' }],
    meaning: Math.abs(endA - endB) < 2
      ? 'They ended up in about the same place, but look at how they got there.'
      : `${best.name} ${did} last year. That doesn’t tell you which one will do better next year.`,
  }
}

function fall(a: Side, b: Side): Question {
  const [fallA, fallB] = [biggestFall(a.worth), biggestFall(b.worth)]
  const answer = (value: number) => ({ value: `${value.toFixed(1)}%`, note: 'from a high point to a later low point' })
  return {
    id: 'fall',
    title: 'How far did it fall at its worst?',
    answers: [answer(fallA), answer(fallB)],
    meaning: Math.abs(fallA - fallB) < 2
      ? 'At their worst, they fell about as far. Could you have held on without selling?'
      : `${(fallA > fallB ? a : b).name} fell further. Could you have held on without selling?`,
  }
}

// Different kinds of business can't be judged by the same price, so each one is compared
// with its own kind.
function pay(a: Side, b: Side): Question {
  const answer = ({ facts, others, kind }: Side): Answer => ({
    value: facts.priceToEarnings ? oneDigit(facts.priceToEarnings) : 'No profit',
    note: others.priceToEarnings ? `Other ${kindNames[kind]}: ${oneDigit(others.priceToEarnings)}` : `Other ${kindNames[kind]} made a loss`,
  })
  const [priceA, priceB] = [a.facts.priceToEarnings, b.facts.priceToEarnings]
  let meaning: string
  if (priceA === null || priceB === null) {
    const losers = [a, b].filter(({ facts }) => facts.priceToEarnings === null).map(({ name }) => name)
    meaning = `${losers.join(' and ')} made a loss in the last year, so this can’t be compared.`
  } else if (a.kind === b.kind) {
    meaning = nearlySame(priceA, priceB)
      ? 'They cost about the same.'
      : `${(priceA > priceB ? a : b).name} costs more. People expect more from it, so it has further to fall if it disappoints.`
  } else {
    meaning = 'They are different kinds of business, so compare each one with its own kind. ' +
      againstOwnKind(a, b, 'costs', ({ facts, others }) => [facts.priceToEarnings, others.priceToEarnings])
  }
  return { id: 'pay', title: 'What do you pay for ₹1 of its yearly profit?', answers: [answer(a), answer(b)], meaning }
}

function earn(a: Side, b: Side): Question {
  const money = (value: number) => (value < 0 ? `Lost ₹${(-value).toFixed(2)}` : `₹${value.toFixed(2)}`)
  const answer = ({ facts, others, kind }: Side): Answer => ({
    value: money(facts.returnOnEquity),
    note: `Other ${kindNames[kind]}: ${money(others.returnOnEquity)}`,
  })
  const [earnA, earnB] = [a.facts.returnOnEquity, b.facts.returnOnEquity]
  let meaning: string
  if (a.kind !== b.kind) {
    meaning = againstOwnKind(a, b, 'earns', ({ facts, others }) => [facts.returnOnEquity, others.returnOnEquity])
  } else if (nearlySame(earnA, earnB)) {
    meaning = 'They earn about the same.'
  } else {
    const [more, less] = earnA > earnB ? [a, b] : [b, a]
    meaning = `${more.name} earns more${comparedWithPrice(more.facts.priceToEarnings, less.facts.priceToEarnings)}`
  }
  return { id: 'earn', title: 'What does it earn on every ₹100 of its own money?', answers: [answer(a), answer(b)], meaning }
}

// Whether the one that earns more also costs more.
function comparedWithPrice(own: number | null, other: number | null): string {
  if (own === null || other === null) return '.'
  if (nearlySame(own, other)) return ', for about the same price. Can you find out why?'
  return own > other ? ', which may be why it costs more.' : ' but costs less. Can you find out what people are worried about?'
}

function againstOwnKind(a: Side, b: Side, verb: string, pick: (side: Side) => [number | null, number | null]): string {
  const part = (side: Side) => {
    const [own, others] = pick(side)
    if (own === null || others === null) return `${side.name} has nothing to compare with`
    return `${side.name} ${verb} ${moreOrLess(own, others)} other ${kindNames[side.kind]}`
  }
  return `${part(a)}, and ${part(b)}.`
}

function surprises(a: Side, b: Side): Question {
  const answer = ({ better, worse }: Side): Answer => ({
    value: better + worse === 0 ? 'As expected' : [better && `${better} better`, worse && `${worse} worse`].filter(Boolean).join(', '),
    note: `out of the last ${SURPRISES_SHOWN} results`,
  })
  const [scoreA, scoreB] = [a.better - a.worse, b.better - b.worse]
  return {
    id: 'surprise',
    title: 'Were its results better or worse than expected?',
    answers: [answer(a), answer(b)],
    // One result more or less could be luck.
    meaning: Math.abs(scoreA - scoreB) < 2
      ? 'Neither has a clearly better record than the other.'
      : `${(scoreA > scoreB ? a : b).name} has the better record. People know that already, so the price may include it.`,
  }
}

function both(a: Side, b: Side): Question {
  const days = daysTogether(a.worth, b.worth)
  const half = a.worth.map((value, i) => (value + b.worth[i]) / 2)
  return {
    id: 'both',
    title: 'Would owning both spread your risk?',
    answers: [
      { value: `${days} days in 100`, note: 'they moved the same way. With no link, it would be about 50' },
      { value: `${biggestFall(half).toFixed(1)}%`, note: 'the biggest fall, with half your money in each' },
    ],
    meaning: days >= OFTEN_TOGETHER
      ? 'They often rise and fall together, so owning both spreads your risk only a little.'
      : 'They move together less often, so owning both spreads your risk more. A fall in the whole market can still hurt both.',
  }
}
