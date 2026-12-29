// The front page. It is printed twice, as a day edition and a night edition,
// one exactly on top of the other. The cursor uncovers the night one.

import { useRef } from 'react'
import { useInkBlob } from '../useInkBlob.ts'
import './FrontPage.css'

interface Props {
  waiting: boolean // is there an unfinished round?
  saveWasBroken: boolean
  onContinue: () => void
  onStart: () => void
  practised: boolean // has the visitor seen the practice run?
  onPractise: (button: HTMLElement) => void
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
  const { waiting, saveWasBroken, onContinue, onStart, practised, onPractise } = props
  const isNew = !waiting && !practised // new visitors are offered the practice run first
  const day = time === 'day'
  const Name = day ? 'h1' : 'p' // the page should have only one main heading
  return (
    <div className={`edition ${time}`}>
      <div className="folio">
        <span className="folio-date">{today}</span>
        <span>A simulation for learning, not investment advice</span>
      </div>

      <Name className="masthead">The Dalal Street Post</Name>

      <div className="portrait" aria-hidden="true" />

      <div className="edition-foot">
        <p className="splash">
          {day ? 'Markets soar as buyers pile in' : 'Markets sink as sellers rush out'}
        </p>

        <div className="intro">
          {waiting ? (
            <p>
              Your round is waiting where you left it. A new round replaces it, with a new past
              and a new future for every company.
            </p>
          ) : (
            <p>
              {saveWasBroken && 'Your saved round couldn’t be opened, so here’s a fresh start. '}
              Read the companies first. Then trade six months of market in a few minutes, with
              ₹10,00,000 of pretend money. Nobody knows what comes next, just like in real life.
            </p>
          )}
          <p className="save-note">Your round saves by itself, in this browser only.</p>
          <div className="intro-buttons">
            {isNew && (
              <button className="solid" onClick={(event) => onPractise(event.currentTarget)}>
                Show me how it works
              </button>
            )}
            {waiting && (
              <button className="solid" onClick={onContinue}>
                Continue your round
              </button>
            )}
            <button className={waiting || isNew ? 'outline' : 'solid'} onClick={onStart}>
              {waiting ? 'Start a new round' : 'Go to the trading desk'}
            </button>
            {!isNew && (
              <button className="plain" onClick={(event) => onPractise(event.currentTarget)}>
                Practise with a guide
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
