// The top-level component. It shows a company's page when the address asks for one, and
// the trading game otherwise. The game stays in place behind it, so nothing is lost.

import { useEffect, useState, useSyncExternalStore } from 'react'
import { stocks } from './data/stocks.ts'
import { CompanyPage } from './screens/CompanyPage.tsx'
import { Desk } from './screens/Desk.tsx'
import { FrontPage } from './screens/FrontPage.tsx'
import { ResultPage } from './screens/ResultPage.tsx'
import { useRound, type RoundControls } from './useRound.ts'

// Long enough to read "The closing bell rings" before the result arrives.
const BELL_TIME = 1600

// Follows the part of the address after the #, such as #company/HDBCBANK.
function watchAddress(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

function App() {
  const round = useRound()
  const address = useSyncExternalStore(watchAddress, () => window.location.hash)
  const [page, symbol] = address.slice(1).split('/')
  const reading = page === 'company' && stocks.some((stock) => stock.symbol === symbol)

  // Going back to the desk returns to the desk, and anything else starts at the top.
  useEffect(() => {
    if (address === '#desk') document.getElementById('desk')!.scrollIntoView({ behavior: 'instant' })
    else window.scrollTo({ top: 0, behavior: 'instant' })
  }, [address])

  return (
    <>
      <div hidden={reading}>
        <TradingGame round={round} />
      </div>
      {reading && <CompanyPage key={symbol} symbol={symbol} round={round} />}
    </>
  )
}

// The front page with the trading desk under it, and the result page that swings down
// over them when a round ends.
function TradingGame({ round }: { round: RoundControls }) {
  const [showResult, setShowResult] = useState(false)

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

  const resultOpen = round.over && showResult
  return (
    <>
      {/* "inert" stops clicks and the keyboard reaching the desk behind the result. */}
      <div className={resultOpen ? 'behind' : undefined} inert={resultOpen}>
        <FrontPage
          waiting={round.underWay}
          saveWasBroken={round.saveWasBroken}
          onContinue={openDesk}
          onStart={startNew}
        />
        <Desk round={round} onReadResult={() => setShowResult(true)} />
      </div>
      {resultOpen && (
        <ResultPage
          game={round.game}
          onStart={startNew}
          onClose={() => setShowResult(false)}
        />
      )}
    </>
  )
}

export default App
