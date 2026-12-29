// Keeps one part of a page sharp while the rest is blurred, and puts the note
// next to it. When the step changes, both glide to the new place.
//
// The blur is one sheet over the whole screen with a window cut out of it. Clicks go
// through the window and nowhere else.

import { useLayoutEffect, useRef, useState, type RefObject } from 'react'

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

const GLIDE = 700 // milliseconds
const PAD = 12 // space between a part and the edge of its window
const GAP = 16 // space between the window and the note, and around the screen
const CORNER = 6
const PHONE = 800 // on anything narrower, the note stays at the bottom, near the thumb

// Starts fast and settles gently.
const settle = (t: number) => 1 - (1 - t) ** 4
const mix = (from: number, to: number, part: number) => from + (to - from) * part
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

const mixBoxes = (a: Box, b: Box, part: number): Box => ({
  x: mix(a.x, b.x, part), y: mix(a.y, b.y, part), width: mix(a.width, b.width, part), height: mix(a.height, b.height, part),
})

// A box with round corners, written as an SVG path.
function outline({ x, y, width, height }: Box): string {
  const r = Math.min(CORNER, width / 2, height / 2)
  const n = (value: number) => value.toFixed(1)
  return `M${n(x + r)} ${n(y)}H${n(x + width - r)}Q${n(x + width)} ${n(y)} ${n(x + width)} ${n(y + r)}` +
    `V${n(y + height - r)}Q${n(x + width)} ${n(y + height)} ${n(x + width - r)} ${n(y + height)}` +
    `H${n(x + r)}Q${n(x)} ${n(y + height)} ${n(x)} ${n(y + height - r)}V${n(y + r)}Q${n(x)} ${n(y)} ${n(x + r)} ${n(y)}Z`
}

type Side = 'right' | 'left' | 'under' | 'bottom'

// Where everything was drawn last, so the next step can glide from there.
interface Drawn {
  window: Box
  note: { x: number; y: number }
  scrolled: number
}

interface Parts {
  sheet: RefObject<HTMLElement | null> // the blur
  ring: RefObject<HTMLElement | null> // the thin line around the window
  note: RefObject<HTMLElement | null>
}

// What scrolls: the box marked "data-scroller" that the guide is in, or else the whole page.
const findScroller = (inside: Element) => inside.closest('[data-scroller]') ?? document.documentElement

// "focus" is the name of a part of the page.
export function useSpotlight({ sheet, ring, note }: Parts, focus: string) {
  const drawn = useRef<Drawn | null>(null)
  const [screen, setScreen] = useState('') // changes when the window does, to lay it all out again

  useLayoutEffect(() => {
    const area = findScroller(sheet.current!)
    const resize = () => setScreen(`${area.clientWidth} ${area.clientHeight}`)
    const watcher = new ResizeObserver(resize)
    watcher.observe(area)
    // A page that is taller than the screen doesn't change size when only the screen does.
    window.addEventListener('resize', resize)
    return () => {
      watcher.disconnect()
      window.removeEventListener('resize', resize)
    }
  }, [sheet])

  useLayoutEffect(() => {
    const area = findScroller(sheet.current!)
    const card = note.current!
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const part = area.querySelector(`[data-part="${focus}"]`)!
    const wide = area.clientWidth
    const tall = area.clientHeight
    const phone = wide < PHONE
    const firstScroll = area.scrollTop
    // The website scrolls smoothly by itself, which would get in the way of the glide.
    const scrollTo = (top: number) => area.scrollTo({ top, behavior: 'instant' })

    // Where the window goes on the screen as it is scrolled now.
    function findPart(): Box {
      const { left, top, width, height } = part.getBoundingClientRect()
      return { x: left - PAD, y: top - PAD, width: width + PAD * 2, height: height + PAD * 2 }
    }

    // How far to scroll from the start so that all of it can be seen, with the note on that side.
    function scrollFor(box: Box, side: Side): number {
      const room = side === 'right' || side === 'left' ? tall : tall - card.offsetHeight - GAP * 2
      if (box.y >= 0 && box.y + box.height <= room) return 0
      const goal = phone || box.height > room ? 0 : (room - box.height) / 2
      const most = area.scrollHeight - tall - firstScroll
      return clamp(box.y - goal, -firstScroll, most)
    }

    function placeNote(box: Box, side: Side) {
      const { offsetWidth: width, offsetHeight: height } = card
      const middle = box.y + box.height / 2 - height / 2
      const spots = {
        right: { x: box.x + box.width + GAP, y: middle },
        left: { x: box.x - width - GAP, y: middle },
        under: { x: box.x + box.width / 2 - width / 2, y: box.y + box.height + GAP },
        bottom: { x: (wide - width) / 2, y: tall },
      }
      const { x, y } = spots[side]
      return { x: clamp(x, GAP, wide - width - GAP), y: clamp(y, GAP, tall - height - GAP) }
    }

    // How much of the window the note would hide on that side, in square pixels.
    function hidden(side: Side): number {
      const now = findPart()
      const box = { ...now, y: now.y - scrollFor(now, side) }
      const { x, y } = placeNote(box, side)
      const across = Math.min(x + card.offsetWidth, box.x + box.width) - Math.max(x, box.x)
      const down = Math.min(y + card.offsetHeight, box.y + box.height) - Math.max(y, box.y)
      return Math.max(0, across) * Math.max(0, down)
    }

    // The side that hides the least. If they are equal, the first one wins.
    const sides: Side[] = phone ? ['bottom'] : ['right', 'left', 'under']
    const side = sides.reduce((best, next) => (hidden(next) < hidden(best) ? next : best))

    const from = drawn.current
    const started = performance.now()
    let frame = 0
    let before = ''
    let place: number | null = null // how far down the page the part is, once the glide is over

    function draw(time: number) {
      const done = calm || !from ? 1 : settle(clamp((time - started) / GLIDE, 0, 1))
      let goal = findPart()
      if (place === null) {
        // Worked out again in every frame, because the note changes size on the way.
        const atStart = { ...goal, y: goal.y + area.scrollTop - firstScroll }
        scrollTo(firstScroll + scrollFor(atStart, side) * done)
        goal = findPart()
        if (done === 1) place = goal.y + area.scrollTop
      } else if (Math.abs(goal.y + area.scrollTop - place) > 1) {
        // Something above it grew or shrank, so follow it.
        scrollTo(goal.y + area.scrollTop * 2 - place)
        goal = findPart()
        place = goal.y + area.scrollTop
      }

      const goalNote = placeNote(goal, side)
      let window = goal
      let noteAt = goalNote
      if (from && done < 1) {
        // The old place moves with the page, so scrolling never tears the two apart.
        const old = { ...from.window, y: from.window.y + from.scrolled - area.scrollTop }
        window = mixBoxes(old, goal, done)
        noteAt = { x: mix(from.note.x, goalNote.x, done), y: mix(from.note.y, goalNote.y, done) }
      }

      const path = `M0 0H${wide}V${tall}H0Z${outline(window)}`
      const all = `${path} ${noteAt.x} ${noteAt.y}`
      if (all !== before) {
        before = all
        sheet.current!.style.clipPath = `path(evenodd, "${path}")`
        const line = ring.current!.style
        line.transform = `translate(${window.x}px, ${window.y}px)`
        line.width = `${window.width}px`
        line.height = `${window.height}px`
        card.style.transform = `translate(${noteAt.x}px, ${noteAt.y}px)`
      }
      drawn.current = { window, note: noteAt, scrolled: area.scrollTop }
      frame = requestAnimationFrame(draw)
    }
    draw(started)
    return () => cancelAnimationFrame(frame)
  }, [sheet, ring, note, focus, screen])
}
