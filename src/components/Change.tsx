import { formatPercent } from '../engine/format.ts'
import './Change.css'

// An arrow as well as a colour, so it can be read without seeing red and green.
export function Change({ percent }: { percent: number }) {
  const text = formatPercent(Math.abs(percent))
  if (text === '0.00%') return <span className="change">{text}</span>
  const up = percent > 0
  return (
    <span className={`change ${up ? 'gain' : 'loss'}`}>
      <span aria-label={up ? 'up' : 'down'}>{up ? '▲' : '▼'}</span> {text}
    </span>
  )
}
