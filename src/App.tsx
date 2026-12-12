// The top-level component: the front page with the trading desk under it, and
// the result page that swings down over them when a round ends.

import { useEffect, useState } from 'react'
import { Desk } from './screens/Desk.tsx'
import { FrontPage } from './screens/FrontPage.tsx'
import { ResultPage } from './screens/ResultPage.tsx'
import { useRound } from './useRound.ts'

// Long enough to read "The closing bell rings" before the result arrives.
const BELL_TIME = 1600

function App() {
  const round = useRound()
  const [showResult, setShowResult] = useState(false)

  useEffect(() => {
    if (!round.over) return
    const timer = setTimeout(() => setShowResult(true), BELL_TIME)
    return () => clearTimeout(timer)
  }, [round.over])

  function start(begin: () => void) {
    begin()
    setShowResult(false)
    document.getElementById('desk')?.scrollIntoView()
  }

  const resultOpen = round.over && showResult
  return (
    <>
      {/* "inert" stops clicks and the keyboard reaching the desk behind the result. */}
      <div className={resultOpen ? 'behind' : undefined} inert={resultOpen}>
        <FrontPage
          waitingAt={round.underWay ? round.game.market.tick : null}
          saveWasBroken={round.saveWasBroken}
          onContinue={() => start(round.resume)}
          onPractice={() => start(round.practise)}
          onChallenge={() => start(round.challenge)}
        />
        <Desk round={round} onReadResult={() => setShowResult(true)} />
      </div>
      {resultOpen && (
        <ResultPage
          game={round.game}
          onPractice={() => start(round.practise)}
          onChallenge={() => start(round.challenge)}
          onClose={() => setShowResult(false)}
        />
      )}
    </>
  )
}

export default App
