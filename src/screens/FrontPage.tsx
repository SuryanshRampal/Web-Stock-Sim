// The front page. It is printed twice, as a day edition and a night edition,
// one exactly on top of the other. The cursor uncovers the night one.

import { useRef } from 'react'
import { ROUND_LENGTH } from '../engine/market.ts'
import { useInkBlob } from '../useInkBlob.ts'
import './FrontPage.css'

interface Props {
  waitingAt: number | null // the tick of an unfinished round, if there is one
  saveWasBroken: boolean
  onContinue: () => void
  onPractice: () => void
  onChallenge: () => void
}

const today = new Intl.DateTimeFormat('en-IN', { dateStyle: 'full' }).format(new Date())

export function FrontPage(props: Props) {
  const areaRef = useRef<HTMLElement>(null)
  const nightRef = useRef<HTMLDivElement>(null)
  useInkBlob(areaRef, nightRef)

  return (
    <header className="front" ref={areaRef}>
      <Edition time="day" {...props} />
      {/* A copy for looks only: "inert" hides it from keyboards and screen readers. */}
      <div className="night-layer" ref={nightRef} inert>
        <Edition time="night" {...props} />
      </div>
    </header>
  )
}

function Edition({ time, ...props }: Props & { time: 'day' | 'night' }) {
  const { waitingAt, saveWasBroken, onContinue, onPractice, onChallenge } = props
  const day = time === 'day'
  const waiting = waitingAt !== null
  const Name = day ? 'h1' : 'p' // the page should have only one main heading
  return (
    <div className={`edition ${time}`}>
      <div className="folio">
        <span className="folio-date">{today}</span>
        <span>A simulation for learning, not investment advice</span>
      </div>

      <Name className="masthead">The Dalal Street Post</Name>

      <div className="portrait" aria-hidden="true" />

      <p className="splash">
        {day ? 'Markets soar as buyers pile in' : 'Markets sink as sellers rush out'}
      </p>

      <div className="intro">
        {waiting ? (
          <p>
            Your round is waiting at tick {waitingAt} of {ROUND_LENGTH}. Starting another one
            replaces it.
          </p>
        ) : (
          <p>
            {saveWasBroken && 'Your saved round couldn’t be opened, so here’s a fresh start. '}
            You never know which market you’re in until it’s over. Trade eight stocks with
            Rs&nbsp;10,00,000 of pretend money, and learn to handle a crash before a real one.
          </p>
        )}
        <div className="intro-buttons">
          {waiting && (
            <button className="solid" onClick={onContinue}>
              Continue your round
            </button>
          )}
          <button className={waiting ? 'outline' : 'solid'} onClick={onChallenge}>
            Trade a secret market
          </button>
          <button className="outline" onClick={onPractice}>
            Practise one you choose
          </button>
        </div>
      </div>
    </div>
  )
}
