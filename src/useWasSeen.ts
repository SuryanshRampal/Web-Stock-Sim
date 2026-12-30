// Tells whether the player has reached a part of a page yet, by scrolling or by a button.
// The page has to be the box marked "data-scroller" around it.

import { useEffect, useState, type RefObject } from 'react'

// On a tall screen the part may be there from the start. Then wait until the page has
// landed and its result has been read.
const READ_FIRST = 2500 // milliseconds

export function useWasSeen(part: RefObject<HTMLElement | null>): boolean {
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    if (seen) return
    const page = part.current!.closest('[data-scroller]')!
    function look() {
      // "offsetTop" ignores animations, which can squash the whole page for a moment.
      // The very bottom of the screen doesn't count.
      if (part.current!.offsetTop < page.scrollTop + page.clientHeight * 0.6) setSeen(true)
    }
    const timer = setTimeout(look, READ_FIRST)
    page.addEventListener('scroll', look)
    return () => {
      clearTimeout(timer)
      page.removeEventListener('scroll', look)
    }
  }, [part, seen])
  return seen
}
