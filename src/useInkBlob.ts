// Moves the wobbly hole that uncovers a second picture under the first one,
// like the bear under the bull.
//
// The second picture is cut to a wobbly circle. Each frame the circle glides
// towards the cursor and stretches in the direction it is moving, like ink.

import { useEffect, type RefObject } from 'react'

const POINTS = 64

// Where the circle wanders when there is no cursor, as parts of the area's size:
// the middle of its path, and how far it goes each way.
export interface Wander {
  x: number
  y: number
  acrossBy: number
  downBy: number
}

const OVER_THE_FACE: Wander = { x: 0.5, y: 0.6, acrossBy: 0.13, downBy: 0.1 }

export function useInkBlob(
  areaRef: RefObject<HTMLElement | null>,
  layerRef: RefObject<HTMLElement | null>,
  wander: Wander = OVER_THE_FACE,
) {
  useEffect(() => {
    const area = areaRef.current
    const layer = layerRef.current
    if (!area || !layer) return

    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    let width = area.clientWidth
    let height = area.clientHeight
    let target: { x: number; y: number } | null = null // null when there is no cursor
    let x = width * wander.x
    let y = height * wander.y
    let speedX = 0
    let speedY = 0
    let size = calm ? 1 : 0
    let frame = 0
    let last = performance.now()

    function paint(time: number) {
      const radius = Math.min(260, Math.max(95, width * 0.145)) * size
      const speed = Math.hypot(speedX, speedY)
      const stretch = Math.min(speed / 2600, 0.45)
      const direction = Math.atan2(speedY, speedX)
      const corners: string[] = []
      for (let i = 0; i < POINTS; i++) {
        const angle = (i / POINTS) * Math.PI * 2
        const wobble = calm
          ? 0
          : 0.05 * Math.sin(angle * 3 + time * 1.3) + 0.035 * Math.sin(angle * 5 - time * 1.9)
        // Longer along the direction of travel, thinner across it.
        const pull = 1 + stretch * Math.cos(2 * (angle - direction))
        const reach = radius * (1 + wobble) * pull
        const px = x + Math.cos(angle) * reach
        const py = y + Math.sin(angle) * reach
        corners.push(`${px.toFixed(1)}px ${py.toFixed(1)}px`)
      }
      layer!.style.clipPath = `polygon(${corners.join(',')})`
    }

    function step(now: number) {
      const seconds = Math.min((now - last) / 1000, 0.04)
      const time = now / 1000
      last = now

      // With no cursor it wanders by itself, so phones see the effect too.
      const goalX = target ? target.x : width * (wander.x + wander.acrossBy * Math.sin(time * 0.55))
      const goalY = target ? target.y : height * (wander.y + wander.downBy * Math.sin(time * 0.83 + 1))
      const pull = target ? 90 : 12
      const drag = target ? 15 : 7
      speedX += ((goalX - x) * pull - speedX * drag) * seconds
      speedY += ((goalY - y) * pull - speedY * drag) * seconds
      x += speedX * seconds
      y += speedY * seconds
      size += (1 - size) * seconds * 2.5

      paint(time)
      frame = requestAnimationFrame(step)
    }

    function follow(event: PointerEvent) {
      const box = area!.getBoundingClientRect()
      target = { x: event.clientX - box.left, y: event.clientY - box.top }
      if (calm) {
        x = target.x
        y = target.y
        paint(0)
      }
    }
    const letGo = () => {
      target = null
    }

    const sizeWatcher = new ResizeObserver(() => {
      width = area.clientWidth
      height = area.clientHeight
      if (calm) paint(0)
    })
    // Stop working when the front page is scrolled out of view.
    const viewWatcher = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame)
      if (!entry.isIntersecting || calm) return
      last = performance.now()
      frame = requestAnimationFrame(step)
    })

    sizeWatcher.observe(area)
    viewWatcher.observe(area)
    area.addEventListener('pointermove', follow)
    area.addEventListener('pointerleave', letGo)
    area.addEventListener('pointercancel', letGo)
    return () => {
      cancelAnimationFrame(frame)
      sizeWatcher.disconnect()
      viewWatcher.disconnect()
      area.removeEventListener('pointermove', follow)
      area.removeEventListener('pointerleave', letGo)
      area.removeEventListener('pointercancel', letGo)
    }
  }, [areaRef, layerRef, wander])
}
