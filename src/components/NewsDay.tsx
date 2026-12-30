// The card under a chart for one day with news. Its buttons step through the other days.

import type { ReactNode } from 'react'
import { dateOfDay } from '../engine/calendar.ts'
import './NewsDay.css'

const longDate = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

interface Props {
  days: number[] // every day with a mark, oldest first
  open: number
  onOpen: (day: number) => void
  children: ReactNode
}

export function NewsDay({ days, open, onOpen, children }: Props) {
  const position = days.indexOf(open)
  const step = (by: number, name: string) => {
    const day = days[position + by]
    return (
      // Not "disabled" at the ends, because that would throw the keyboard off the button.
      <button aria-disabled={day === undefined} onClick={() => day !== undefined && onOpen(day)}>
        {name}
      </button>
    )
  }
  return (
    <section className="news-day" aria-label="A day with news">
      <div className="news-day-top">
        <p>{longDate.format(dateOfDay(open))}</p>
        <div>
          {step(-1, 'Earlier')}
          {step(1, 'Later')}
        </div>
      </div>
      <div aria-live="polite">{children}</div>
    </section>
  )
}
