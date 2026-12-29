// Lets something fade away before it is taken off the page.

import { useState } from 'react'

const LEAVING = 450 // milliseconds, the same as in the CSS

export function useLeaving() {
  const [leaving, setLeaving] = useState(false)

  function leave(then: () => void) {
    if (leaving) return
    setLeaving(true)
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    setTimeout(then, calm ? 0 : LEAVING)
  }
  return { leaving, leave }
}
