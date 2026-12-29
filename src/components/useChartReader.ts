// Lets a chart be read day by day, with a mouse, a finger or the arrow keys.

import { useState, type KeyboardEvent, type PointerEvent } from 'react'

// "last" is the number of the newest day, counted from 0 on the left.
export function useChartReader(last: number) {
  const [pointed, setPointed] = useState<number | null>(null)
  const reading = pointed === null ? last : Math.min(pointed, last)

  function follow(event: PointerEvent<HTMLElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const part = (event.clientX - box.left) / box.width
    setPointed(Math.round(Math.min(1, Math.max(0, part)) * last))
  }

  function moveWithKeys(event: KeyboardEvent) {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, PageDown: -20, PageUp: 20 }
    const step = steps[event.key]
    if (!step) return
    event.preventDefault()
    setPointed(Math.min(last, Math.max(0, reading + step)))
  }

  return {
    reading, // the day being read, or the newest one
    isReading: pointed !== null,
    // Everything the chart's own element needs.
    slider: {
      role: 'slider',
      tabIndex: 0,
      'aria-valuemin': 0,
      'aria-valuemax': last,
      'aria-valuenow': reading,
      onPointerMove: follow,
      onPointerDown: follow,
      onPointerLeave: () => setPointed(null),
      onKeyDown: moveWithKeys,
      onBlur: () => setPointed(null),
    },
  }
}
