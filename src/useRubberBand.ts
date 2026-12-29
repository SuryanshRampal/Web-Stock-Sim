// Lets a note be pulled left and right, like the pages of a photo album. Pulling left goes
// on and pulling right goes back. Where there is nowhere to go, it stretches less and less,
// like a rubber band, and springs back when it is let go.

import { useRef, type PointerEvent } from 'react'

const START = 8 // pixels before a press counts as a pull
const FAR_ENOUGH = 70 // pixels to turn the page

// The harder it is pulled, the less it gives.
const stretch = (distance: number) => Math.sign(distance) * 90 * (1 - 1 / (Math.abs(distance) / 160 + 1))

interface Moves {
  onNext?: () => void // left out when there is nothing to go on to
  onBack?: () => void
  onRefuse: () => void // it was pulled somewhere it can't go
}

export function useRubberBand({ onNext, onBack, onRefuse }: Moves) {
  const pull = useRef<{ x: number; pulling: boolean } | null>(null)

  function show(card: HTMLElement, distance: number, pulling: boolean) {
    card.style.setProperty('--pull', `${distance}px`)
    card.toggleAttribute('data-pulling', pulling)
  }

  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.isPrimary && event.button === 0) pull.current = { x: event.clientX, pulling: false }
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      if (!pull.current) return
      const distance = event.clientX - pull.current.x
      if (!pull.current.pulling) {
        if (Math.abs(distance) < START) return
        pull.current.pulling = true
        // From here on, letting go over a button doesn't press it.
        event.currentTarget.setPointerCapture(event.pointerId)
      }
      const free = distance < 0 ? onNext : onBack
      show(event.currentTarget, free ? distance : stretch(distance), true)
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      const was = pull.current
      pull.current = null
      if (!was?.pulling) return
      show(event.currentTarget, 0, false)
      const distance = event.clientX - was.x
      if (Math.abs(distance) < FAR_ENOUGH) return
      const go = (distance < 0 ? onNext : onBack) ?? onRefuse
      go()
    },
    onPointerCancel(event: PointerEvent<HTMLElement>) {
      pull.current = null
      show(event.currentTarget, 0, false)
    },
  }
}
