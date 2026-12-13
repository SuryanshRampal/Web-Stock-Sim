// Runs a round for the screen: the timer, the speed, the trades and the saving.
// A "hook" is a function that gives a component some state to use.

import { useEffect, useRef, useState } from 'react'
import {
  newSeed,
  startChallenge,
  startPractice,
  switchScenario,
  trade,
  triggerNews,
  type Game,
  type PracticeScenario,
} from './engine/game.ts'
import { isRoundOver } from './engine/market.ts'
import { advanceRound, beginRound, type Round } from './engine/round.ts'
import { decodeRound, encodeRound } from './engine/save.ts'
import { lastClosedDay, openingOn } from './engine/today.ts'

const SAVE_NAME = 'dalal-street-post-round'
const SAVE_EVERY = 10 // ticks

// Every new round opens at the last closing prices before today.
const todaysOpening = () => openingOn(lastClosedDay())
const newPractice = () => beginRound(startPractice('Sideways', newSeed(), todaysOpening()))

// Something worth keeping: the round has started, and it isn't finished.
const isUnderWay = ({ game }: Round) =>
  !isRoundOver(game.market) && (game.market.tick > 0 || game.portfolio.trades.length > 0)

// Some browsers block storage, for example in private windows. The game still
// works then. It just can't remember the round.
function store(round: Round) {
  try {
    if (isUnderWay(round)) localStorage.setItem(SAVE_NAME, encodeRound(round))
    else localStorage.removeItem(SAVE_NAME)
  } catch {
    // Nothing to do: there is nowhere to save.
  }
}

function openSaved(): { round: Round; broken: boolean } {
  let text: string | null = null
  try {
    text = localStorage.getItem(SAVE_NAME)
  } catch {
    // Treated the same as having no save.
  }
  const saved = text === null ? null : decodeRound(text)
  if (saved && isUnderWay(saved)) return { round: saved, broken: false }
  return { round: newPractice(), broken: text !== null && !saved }
}

export function useRound() {
  const [opened] = useState(openSaved)
  const [round, setRound] = useState(opened.round)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [message, setMessage] = useState('')

  const over = isRoundOver(round.game.market)
  const running = playing && !over

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setRound(advanceRound), 1000 / speed)
    return () => clearInterval(timer)
  }, [running, speed])

  // Save now and then while playing, and on every change while paused.
  const latest = useRef(round)
  useEffect(() => {
    latest.current = round
    if (!running || round.game.market.tick % SAVE_EVERY === 0) store(round)
  }, [round, running])

  // Save the very latest state when the page is closed, refreshed or hidden.
  useEffect(() => {
    const saveLatest = () => store(latest.current)
    window.addEventListener('pagehide', saveLatest)
    document.addEventListener('visibilitychange', saveLatest)
    return () => {
      window.removeEventListener('pagehide', saveLatest)
      document.removeEventListener('visibilitychange', saveLatest)
    }
  }, [])

  function begin(newRound: Round, startNow: boolean) {
    setRound(newRound)
    setMessage('')
    setPlaying(startNow)
  }

  const setGame = (game: Game) => setRound({ ...round, game })

  return {
    ...round,
    over,
    running,
    speed,
    message,
    underWay: isUnderWay(round),
    saveWasBroken: opened.broken,
    setSpeed,
    togglePlaying: () => setPlaying(!playing),
    resume: () => setPlaying(true),
    pause: () => setPlaying(false),
    // Practice waits, so there is time to choose the market first.
    practise: () => begin(newPractice(), false),
    challenge: () => begin(beginRound(startChallenge(newSeed(), todaysOpening())), true),
    breakNews: () => setGame(triggerNews(round.game)),
    changeMarket: (scenario: PracticeScenario) => setGame(switchScenario(round.game, scenario)),

    placeTrade(type: 'buy' | 'sell', symbol: string, quantity: number) {
      const result = trade(round.game, type, symbol, quantity)
      if (!result.ok) return setMessage(result.message)
      setGame(result.game)
      setMessage(`${type === 'buy' ? 'Bought' : 'Sold'} ${quantity} ${symbol}.`)
    },
  }
}

export type RoundControls = ReturnType<typeof useRound>
