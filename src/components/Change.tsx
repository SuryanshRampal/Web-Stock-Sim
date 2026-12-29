import { formatPercent } from '../engine/format.ts'
import './Change.css'

// An arrow as well as a colour, so it can be read without seeing red and green.
// Estimates are shown with one decimal, because two would make them look too exact.
export function Change({ percent, estimate = false }: { percent: number; estimate?: boolean }) {
  const size = Math.abs(percent)
  const text = estimate ? `${size.toFixed(1)}%` : formatPercent(size)
  if (parseFloat(text) === 0) return <span className="change">{text}</span>
  const up = percent > 0
  return (
    <span className={`change ${up ? 'gain' : 'loss'}`}>
      <span aria-label={up ? 'up' : 'down'}>{up ? '▲' : '▼'}</span> {text}
    </span>
  )
}
