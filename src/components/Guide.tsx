// A guide that points at one part of a page at a time. It blurs everything else, and a dark
// note beside the part says what to do. The practice run and the company pages both use it.
// Parts are found by their "data-part" name.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useRubberBand } from '../useRubberBand.ts'
import { useSpotlight } from '../useSpotlight.ts'
import './Guide.css'

interface Props<Step extends string> {
  label: string // what screen readers call it
  focus: string // the part to keep sharp
  step: Step // a new step brings new words
  number: number // which step it is, out of "total"
  total: number // a single step doesn't show a count
  leaving: boolean
  write: (step: Step) => ReactNode
  onNext?: () => void // left out when the player has to use the page to go on
  nextLabel?: string
  onBack?: () => void
  onSkip: () => void
  ending?: ReactNode // the buttons of the last step, which can't be skipped
}

export function Guide<Step extends string>(props: Props<Step>) {
  const { label, focus, step, number, total, leaving, write, onNext, nextLabel = 'Next', onBack, onSkip, ending } = props
  const sheet = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const note = useRef<HTMLElement>(null)
  useSpotlight({ sheet, ring, note }, focus)

  // Makes the window blink, to say "the next thing to do is in here".
  function pointAgain() {
    ring.current?.animate?.([{ outlineOffset: '0px', outlineColor: 'currentColor' }, { outlineOffset: '12px', outlineColor: 'transparent' }], {
      duration: 600, iterations: 2, easing: 'ease-out',
    })
  }
  const band = useRubberBand({ onNext, onBack, onRefuse: pointAgain })

  useEffect(() => {
    function escape(event: KeyboardEvent) {
      // If a report is open on top, Escape only closes the report.
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) onSkip()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [onSkip])

  return (
    <div className={`guide ${leaving ? 'leaving' : ''}`}>
      <div className="guide-room" />
      <div className="guide-sheet" ref={sheet} onClick={pointAgain} />
      <div className="guide-ring" ref={ring} aria-hidden="true" />
      <section className="guide-note" ref={note} role="dialog" aria-label={label} {...band}>
        <div className="guide-card">
          {total > 1 && (
            <div className="guide-top">
              <p className="guide-count">
                <span className="guide-bars" aria-hidden="true">
                  {Array.from({ length: total }, (_, i) => (
                    <i key={i} className={i < number ? 'done' : ''} />
                  ))}
                </span>
                Step {number} of {total}
              </p>
              {!ending && (
                <button className="guide-quiet" onClick={onSkip}>
                  Skip
                </button>
              )}
            </div>
          )}
          <Crossfade step={step} write={write} />
          {(onNext || onBack || ending) && (
            <div className="guide-buttons">
              {onBack && (
                <button className="guide-quiet" onClick={onBack}>
                  Back
                </button>
              )}
              {onNext && <button onClick={onNext}>{nextLabel}</button>}
              {ending}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

// Shows the words for a step. When the step changes, the old words blur away while the
// new ones come into focus, and the card grows or shrinks to fit.
function Crossfade<Step extends string>({ step, write }: { step: Step; write: (step: Step) => ReactNode }) {
  const [shown, setShown] = useState<{ now: Step; before: Step | null }>({ now: step, before: null })
  if (shown.now !== step) setShown({ now: step, before: shown.now })

  const box = useRef<HTMLDivElement>(null)
  const words = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const watcher = new ResizeObserver(() => {
      box.current!.style.height = `${words.current!.offsetHeight}px`
    })
    watcher.observe(words.current!)
    // Moves the keyboard and screen readers to the new words.
    words.current!.focus({ preventScroll: true })
    return () => watcher.disconnect()
  }, [step])

  return (
    <div className="guide-words" ref={box}>
      {shown.before && (
        <div className="old" key={shown.before} inert>
          {write(shown.before)}
        </div>
      )}
      <div className="new" key={step} ref={words} tabIndex={-1}>
        {write(step)}
      </div>
    </div>
  )
}
