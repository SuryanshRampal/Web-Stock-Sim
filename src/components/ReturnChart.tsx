// The result chart. It is drawn twice: your round on top, buy and hold underneath
// in swapped colours. The cursor uncovers the second one.

import { useRef } from 'react'
import { formatPercent } from '../engine/format.ts'
import { useInkBlob, type Wander } from '../useInkBlob.ts'
import './ReturnChart.css'

const ALONG_THE_LINE: Wander = { x: 0.6, y: 0.55, acrossBy: 0.3, downBy: 0.15 }

interface Props {
  you: number[] // returns in percent, one per tick
  hold: number[]
  flipped: boolean // true when the page itself is the night edition
}

export function ReturnChart({ you, hold, flipped }: Props) {
  const areaRef = useRef<HTMLDivElement>(null)
  const layerRef = useRef<HTMLDivElement>(null)
  useInkBlob(areaRef, layerRef, ALONG_THE_LINE)

  // Both layers share one scale, so the lines can be compared.
  const high = Math.max(1, ...you, ...hold)
  const low = Math.min(-1, ...you, ...hold)
  const toLine = (values: number[]) =>
    values.map((value, i) => `${i ? 'L' : 'M'}${i} ${(((high - value) / (high - low)) * 100).toFixed(2)}`).join('')
  const lines = { you: toLine(you), hold: toLine(hold) }
  const startY = (high / (high - low)) * 100
  const width = you.length - 1

  const layer = (title: string, main: string, faint: string | null, final: number) => (
    <>
      <p className="return-title">
        {title} <strong>{formatPercent(final)}</strong>
      </p>
      <svg viewBox={`0 0 ${width} 100`} preserveAspectRatio="none">
        <line className="return-start" x1="0" x2={width} y1={startY} y2={startY} />
        {faint && <path className="return-faint" d={faint} />}
        <path className="return-line" d={main} />
      </svg>
    </>
  )

  return (
    <figure className="return">
      <div
        className="return-area"
        ref={areaRef}
        role="img"
        aria-label={`Your return was ${formatPercent(you.at(-1)!)}. Buy and hold returned ${formatPercent(hold.at(-1)!)}.`}
      >
        <div className="return-layer">{layer('You', lines.you, null, you.at(-1)!)}</div>
        <div className={`return-layer return-under ${flipped ? 'day' : 'night'}`} ref={layerRef}>
          {layer('Buy and hold', lines.hold, lines.you, hold.at(-1)!)}
        </div>
      </div>
      <figcaption>
        Move across the chart to uncover buy and hold: the same money split over all eight stocks
        and left alone.
      </figcaption>
    </figure>
  )
}
