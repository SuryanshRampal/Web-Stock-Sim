// What one day with news did to a share: the headlines, what moved the price, and what to
// learn from it.

import { Change } from '../components/Change.tsx'
import type { DayMove } from '../engine/dayMoved.ts'
import { causeNames } from '../engine/whyMoved.ts'
import './DayMoved.css'

export function DayMoved({ move: { headlines, total, parts, meaning } }: { move: DayMove }) {
  const [main, ...more] = headlines
  return (
    <div className="day-moved">
      <div>
        <p className="day-moved-headline">{main}</p>
        {more.map((headline) => (
          <p key={headline}>Also: {headline}</p>
        ))}
        <p className="day-moved-meaning">{meaning}</p>
      </div>
      <dl>
        {parts.map(({ cause, percent }) => (
          <div key={cause}>
            <dt>{causeNames[cause]}</dt>
            <dd>
              <Change percent={percent} estimate />
            </dd>
          </div>
        ))}
        <div className="day-moved-total">
          <dt>The price that day</dt>
          <dd>
            <Change percent={total} estimate />
          </dd>
        </div>
      </dl>
    </div>
  )
}
