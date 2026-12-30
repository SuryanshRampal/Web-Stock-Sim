// Runs a guide on a page: it opens by itself on the first visit, and from a button after that.

import { useEffect, useState } from 'react'
import { hasSeen, rememberSeen, type GuideName } from './seenGuides.ts'

const LOOK_FIRST = 700 // milliseconds to see the page before the guide opens by itself

// What a part of the page needs, so that the guide can point at it.
export interface Part {
  'data-part': string
  inert: boolean
}

// It waits until "ready", for a guide to something that isn't on the screen at first.
export function usePageGuide<Step extends string>(name: GuideName, firstStep: Step, ready = true) {
  const [step, setStep] = useState<Step | null>(null)
  const guided = step !== null

  useEffect(() => {
    if (!ready || hasSeen(name)) return
    const timer = setTimeout(() => setStep((now) => now ?? firstStep), LOOK_FIRST)
    return () => clearTimeout(timer)
  }, [name, firstStep, ready])

  return {
    step,
    guided,
    setStep,
    close() {
      rememberSeen(name)
      setStep(null)
    },
    // Names a part, and switches it off while the guide is pointing somewhere else.
    part: (part: string): Part => ({ 'data-part': part, inert: guided && step !== part }),
  }
}
