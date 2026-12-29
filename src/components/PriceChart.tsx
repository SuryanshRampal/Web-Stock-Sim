// The price chart. The full width is the whole round, so the empty part on the
// right shows how much time is left.

import { useLayoutEffect, useRef } from 'react'
import { ROUND_LENGTH } from '../engine/market.ts'
import './PriceChart.css'

interface Props {
  values: number[] // change since the start in percent, one per tick
  newsTicks: number[]
  label: string
}

export function PriceChart({ values, newsTicks, label }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const lineRef = useRef<SVGPathElement>(null)
  const areaRef = useRef<SVGPathElement>(null)
  const startRef = useRef<SVGLineElement>(null)
  const dotRef = useRef<HTMLSpanElement>(null)

  // What is drawn right now. Each frame it moves a little towards the real
  // values, so new ticks glide in and changing stock bends one line into another.
  const shown = useRef({ points: [0], low: -2, high: 2 })

  // A layout effect stops at the same moment the chart is taken away. A normal one stops a
  // little later, and could still try to draw on a chart that is gone.
  useLayoutEffect(() => {
    const box = boxRef.current!
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0

    const low = Math.min(-2, ...values) * 1.12
    const high = Math.max(2, ...values) * 1.12

    function drawFrame() {
      const now = shown.current
      const ease = calm ? 1 : 0.2
      let moving = false
      const glide = (from: number, to: number) => {
        const next = from + (to - from) * ease
        if (Math.abs(to - next) < 0.004) return to
        moving = true
        return next
      }

      now.points.length = Math.min(now.points.length, values.length)
      values.forEach((value, i) => {
        now.points[i] = glide(now.points[i] ?? now.points[i - 1] ?? 0, value)
      })
      now.low = glide(now.low, low)
      now.high = glide(now.high, high)

      const width = box.clientWidth
      const height = box.clientHeight
      const toX = (tick: number) => (tick / ROUND_LENGTH) * width
      const toY = (value: number) => ((now.high - value) / (now.high - now.low)) * height

      const path = now.points
        .map((value, i) => `${i ? 'L' : 'M'}${toX(i).toFixed(1)} ${toY(value).toFixed(1)}`)
        .join('')
      const lastX = toX(now.points.length - 1)
      const lastY = toY(now.points.at(-1)!)
      const startY = toY(0).toFixed(1)

      lineRef.current!.setAttribute('d', path)
      areaRef.current!.setAttribute('d', `${path}L${lastX.toFixed(1)} ${startY}L0 ${startY}Z`)
      startRef.current!.setAttribute('y1', startY)
      startRef.current!.setAttribute('y2', startY)
      dotRef.current!.style.transform = `translate(${lastX}px, ${lastY}px)`

      if (moving) frame = requestAnimationFrame(drawFrame)
    }

    // This also runs once straight away, so it does the first drawing too.
    const watcher = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      drawFrame()
    })
    watcher.observe(box)
    return () => {
      cancelAnimationFrame(frame)
      watcher.disconnect()
    }
  }, [values])

  const change = values.at(-1)!
  return (
    <div className="chart" ref={boxRef} role="img" aria-label={label}>
      <svg aria-hidden="true">
        <defs>
          {/* Thin lines, to match the engraved drawings. */}
          <pattern id="engraving" width="8" height="4" patternUnits="userSpaceOnUse">
            <rect width="8" height="1" />
          </pattern>
        </defs>
        <path ref={areaRef} className="chart-area" fill="url(#engraving)" />
        <line ref={startRef} className="chart-start" x1="0" x2="100%" />
        {newsTicks.map((tick, i) => {
          const x = `${(tick / ROUND_LENGTH) * 100}%`
          return <line key={i} className="chart-news" x1={x} x2={x} y1="0" y2="100%" />
        })}
        <path ref={lineRef} className="chart-line" />
      </svg>
      <span ref={dotRef} className={`chart-dot ${change < 0 ? 'loss' : 'gain'}`} />
    </div>
  )
}
