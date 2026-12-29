// Runs a round for the screen: the timer, the speed, the trades and the saving.
// A "hook" is a function that gives a component some state to use.

import { useEffect, useRef, useState } from 'react'
import { newGameNumber, startGame, tickGame, trade, type Game } from './engine/game.ts'
import { isRoundOver, isShutForResults } from './engine/market.ts'
import { startPractice } from './engine/practice.ts'
import { decodeGame, encodeGame } from './engine/save.ts'
import { FIRST_GAME, lastClosedDay } from './engine/today.ts'

const SAVE_NAME = 'dalal-street-post-round'
const SAVE_EVERY = 10 // ticks

// Has the player done anything yet that would be lost?
const hasBegun = ({ market, portfolio }: Game) => market.tick > 0 || portfolio.trades.length > 0

// Some browsers block storage, for example in private windows. The game still
// works then. It just can't remember the round.
function store(game: Game) {
  try {
    localStorage.setItem(SAVE_NAME, encodeGame(game))
  } catch {
    // Nothing to do: there is nowhere to save.
  }
}

// Carries on with the saved round. A round that hasn't begun keeps its companies, but
// starts from the newest day. A finished one makes way for a new game.
function openSaved(): { game: Game; broken: boolean } {
  let text: string | null = null
  try {
    text = localStorage.getItem(SAVE_NAME)
  } catch {
    // Treated the same as having no save.
  }
  const saved = text === null ? null : decodeGame(text)
  if (!saved) return { game: startGame(FIRST_GAME, lastClosedDay()), broken: text !== null }
  if (isRoundOver(saved.market)) return { game: startGame(newGameNumber(), lastClosedDay()), broken: false }
  if (!hasBegun(saved)) return { game: startGame(saved.market.game, lastClosedDay()), broken: false }
  return { game: saved, broken: false }
}

// A practice round has its own money and is never saved, so it can't touch the real one.
export function useRound(practice = false) {
  const [opened] = useState(() => (practice ? { game: startPractice(), broken: false } : openSaved()))
  const [game, setGame] = useState(opened.game)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [message, setMessage] = useState('')

  const over = isRoundOver(game.market)
  const running = playing && !over

  // The timer and the saving always need the newest game, not the one they started with.
  const latest = useRef(game)
  useEffect(() => {
    latest.current = game
    if (!practice && (!running || game.market.tick % SAVE_EVERY === 0)) store(game)
  }, [game, running, practice])

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => {
      const next = tickGame(latest.current)
      latest.current = next
      setGame(next)
      // The clock stops by itself when results come out, so there is time to read them.
      if (isShutForResults(next.market)) setPlaying(false)
    }, 1000 / speed)
    return () => clearInterval(timer)
  }, [running, speed])

  // Save the very latest state when the page is closed, refreshed or hidden.
  useEffect(() => {
    if (practice) return
    const saveLatest = () => store(latest.current)
    window.addEventListener('pagehide', saveLatest)
    document.addEventListener('visibilitychange', saveLatest)
    return () => {
      window.removeEventListener('pagehide', saveLatest)
      document.removeEventListener('visibilitychange', saveLatest)
    }
  }, [practice])

  return {
    game,
    over,
    running,
    speed,
    message,
    underWay: hasBegun(game) && !over,
    shutForResults: isShutForResults(game.market),
    saveWasBroken: opened.broken,
    setSpeed,
    togglePlaying() {
      setPlaying(!playing)
      setMessage('')
    },
    pause: () => setPlaying(false),

    // A new game means new pasts and new futures for every company. The clock waits, so
    // there is time to read before trading.
    startNew() {
      setPlaying(false)
      setMessage('')
      if (hasBegun(game)) setGame(startGame(newGameNumber(), lastClosedDay()))
    },

    placeTrade(type: 'buy' | 'sell', symbol: string, quantity: number) {
      const result = trade(game, type, symbol, quantity)
      if (!result.ok) return setMessage(result.message)
      setGame(result.game)
      setMessage(`${type === 'buy' ? 'Bought' : 'Sold'} ${quantity} ${symbol}.`)
    },
  }
}

export type RoundControls = ReturnType<typeof useRound>
