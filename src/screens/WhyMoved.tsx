// The end of the result page: why each share the player bought went up or down. Someone
// who didn't buy anything sees all eight.

import { useState, type RefObject } from 'react'
import { Change } from '../components/Change.tsx'
import { whySteps, type WhyStep } from '../data/readingSteps.ts'
import { stocks } from '../data/stocks.ts'
import type { Game } from '../engine/game.ts'
import { getDay } from '../engine/market.ts'
import { explainMove, reasonNames } from '../engine/realCauses.ts'
import { worldOn } from '../engine/today.ts'
import { sharesTraded } from '../engine/whyMoved.ts'
import type { Part } from '../usePageGuide.ts'
import './WhyMoved.css'

interface Props {
  game: Game
  heading: RefObject<HTMLHeadingElement | null> // so a button higher up can jump here
  guide: { guided: boolean; setStep: (step: WhyStep) => void; part: (name: string) => Part }
}

export function WhyMoved({ game, heading, guide }: Props) {
  const { market, portfolio } = game
  const { guided, setStep, part } = guide
  const bought = sharesTraded(portfolio)
  const shown = bought.length > 0 ? bought : stocks.map(({ symbol }) => symbol)
  const day = getDay(market)
  const world = worldOn(market.game, day)
  const moves = shown.map((symbol) => explainMove(world, symbol, market.opening.day, day))
  const [chosen, setChosen] = useState(shown[0])
  const { parts, meaning, name, total } = moves.find(({ symbol }) => symbol === chosen)!

  // Every share uses the same scale, so a longer bar always means a bigger move.
  const longest = Math.max(...moves.flatMap((move) => move.parts.map(({ percent }) => Math.abs(percent))), 1)

  return (
    <section className="why" aria-labelledby="why-title">
      <div className="why-intro" {...part('shares')}>
        <h3 id="why-title" ref={heading} tabIndex={-1}>
          {bought.length > 0 ? 'Why your shares moved' : 'Why shares moved'}
        </h3>
        <p>
          {bought.length > 0
            ? 'These are for the whole six months, even if you owned a share for only part of them.'
            : 'You didn’t buy any this time, so here are all eight, over the whole six months.'}{' '}
          <button className="why-guide" inert={guided} onClick={() => setStep(whySteps[0])}>
            Guide me
          </button>
        </p>
        <div className="why-shares" role="group" aria-label="Choose a share">
          {moves.map((move) => (
            <button key={move.symbol} aria-pressed={move.symbol === chosen} onClick={() => setChosen(move.symbol)}>
              {move.name} <Change percent={move.total} estimate />
            </button>
          ))}
        </div>
      </div>

      <div {...part('parts')} inert={guided}>
        <p className="why-meaning" aria-live="polite">
          {meaning}
        </p>
        <ul aria-label={`What moved ${name}`}>
          {parts.map(({ reason, percent, notes }) => (
            <li key={reason} data-part={reason}>
              <span className="why-cause">{reasonNames[reason]}</span>
              <span className="why-bar" aria-hidden="true">
                <i className={percent < 0 ? 'down' : ''} style={{ width: `${(Math.abs(percent) / longest) * 50}%` }} />
              </span>
              <Change percent={percent} estimate />
              {notes.map((note) => (
                <span key={note} className="why-note">
                  {note}
                </span>
              ))}
            </li>
          ))}
          <li className="why-total">
            <span className="why-cause">All together</span>
            <Change percent={total} estimate />
          </li>
        </ul>
        <p className="why-note">
          The whole market means every company, not only the eight here. These reasons come straight from the simulator. In real life,
          nobody gets to see them all.
        </p>
      </div>
    </section>
  )
}
