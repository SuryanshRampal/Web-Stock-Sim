// The top-level component. It shows a company's page or two companies side by side when the
// address asks for them, and the trading game otherwise. The game stays in place behind it, so nothing is lost.

import { useEffect, useState, useSyncExternalStore } from 'react'
import { stocks } from './data/stocks.ts'
import { getDay } from './engine/market.ts'
import { worldOn } from './engine/today.ts'
import { ChooseGuide } from './screens/ChooseGuide.tsx'
import { ComparePage } from './screens/ComparePage.tsx'
import { CompanyPage } from './screens/CompanyPage.tsx'
import { Desk } from './screens/Desk.tsx'
import { FrontPage } from './screens/FrontPage.tsx'
import { PracticeRun } from './screens/PracticeRun.tsx'
import { ResultPage } from './screens/ResultPage.tsx'
import { hasSeen, rememberSeen } from './seenGuides.ts'
import { useRound, type RoundControls } from './useRound.ts'

// Long enough to read "The closing bell rings" before the result arrives.
const BELL_TIME = 1600

// Follows the part of the address after the #, such as #company/HDBCBANK
// or #compare/HDBCBANK/ICIDIBANK.
function watchAddress(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

const isStock = (symbol: string | undefined) => stocks.some((stock) => stock.symbol === symbol)

function App() {
  const round = useRound()
  const address = useSyncExternalStore(watchAddress, () => window.location.hash)
  const [page, symbol, other] = address.slice(1).split('/')
  const reading = page === 'company' && isStock(symbol)
  const comparing = page === 'compare' && isStock(symbol) && isStock(other) && symbol !== other
  // Choosing another company to compare isn't a new page, so it doesn't scroll.
  const place = comparing ? 'compare' : address

  // Going back to the desk returns to the desk, and anything else starts at the top.
  useEffect(() => {
    if (place === '#desk') document.getElementById('desk')!.scrollIntoView({ behavior: 'instant' })
    else window.scrollTo({ top: 0, behavior: 'instant' })
  }, [place])

  return (
    <>
      <div hidden={reading || comparing}>
        <TradingGame round={round} />
      </div>
      {reading && <CompanyPage key={symbol} symbol={symbol} round={round} />}
      {comparing && <ComparePage first={symbol} second={other} round={round} />}
    </>
  )
}

// The front page with the trading desk under it, and the result page that swings down
// over them when a round ends.
function TradingGame({ round }: { round: RoundControls }) {
  const [showResult, setShowResult] = useState(false)
  const [practised, setPractised] = useState(() => hasSeen('practice'))
  // Where the practice run opens from, or null when it is closed.
  const [practice, setPractice] = useState<{ x: number; y: number } | null>(null)
  // The guide for choosing a company, which comes after the practice run.
  const [choosing, setChoosing] = useState(false)
  const [choice, setChoice] = useState<string | null>(null)

  useEffect(() => {
    if (!round.over) return
    const timer = setTimeout(() => setShowResult(true), BELL_TIME)
    return () => clearTimeout(timer)
  }, [round.over])

  // The desk opens with the clock stopped, so there is time to read before trading.
  function openDesk() {
    setShowResult(false)
    document.getElementById('desk')?.scrollIntoView()
  }
  function startNew() {
    round.startNew()
    openDesk()
  }

  // The practice run grows out of the button that was pressed.
  function openPractice(button: HTMLElement) {
    round.pause()
    const { left, top, width, height } = button.getBoundingClientRect()
    setPractice({ x: left + width / 2, y: top + height / 2 })
  }
  function closePractice() {
    rememberSeen('practice')
    setPractised(true)
    setPractice(null)
  }
  // The real desk is already in place when the practice run fades away over it.
  function finishPractice() {
    closePractice()
    const desk = document.getElementById('desk')!
    desk.scrollIntoView({ behavior: 'instant' })
    if (!round.underWay && !hasSeen('reading')) {
      setChoice(null)
      setChoosing(true)
      return
    }
    // Wait for the page to be usable again, then put the keyboard on its main button.
    requestAnimationFrame(() => desk.querySelector<HTMLElement>('.desk-play')?.focus({ preventScroll: true }))
  }
  // The same as pressing "Read about ..." on the desk.
  function readChoice() {
    setChoosing(false)
    window.history.replaceState(null, '', '#desk')
    window.location.hash = `company/${choice}`
  }
  function skipPractice() {
    closePractice()
    // The button that opened it may be gone, so go to the first one there is now.
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.edition.day .intro-buttons button')?.focus({ preventScroll: true }))
  }

  const resultOpen = round.over && showResult
  return (
    <>
      {/* "inert" stops clicks and the keyboard reaching the desk behind the result. */}
      <div className={resultOpen ? 'behind' : undefined} inert={resultOpen || practice !== null}>
        <div inert={choosing}>
          <FrontPage
            waiting={round.underWay}
            saveWasBroken={round.saveWasBroken}
            onContinue={openDesk}
            onStart={startNew}
            practised={practised}
            onPractise={openPractice}
          />
        </div>
        <Desk
          round={round}
          onReadResult={() => setShowResult(true)}
          guide={
            choosing
              ? { practice: false, focus: 'shares', chosen: choice !== null, onChoose: setChoice, onRead: () => setChoosing(false) }
              : undefined
          }
        />
      </div>
      {resultOpen && (
        <ResultPage
          game={round.game}
          onStart={startNew}
          onClose={() => setShowResult(false)}
        />
      )}
      {choosing && (
        <ChooseGuide
          symbol={choice}
          world={worldOn(round.game.market.game, getDay(round.game.market))}
          onRead={readChoice}
          onBack={() => setChoice(null)}
          onClose={() => setChoosing(false)}
        />
      )}
      {practice && <PracticeRun from={practice} waiting={round.underWay} onSkip={skipPractice} onFinish={finishPractice} />}
    </>
  )
}

export default App
