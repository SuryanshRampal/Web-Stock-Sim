// Points at the "Compare with ..." link once, and asks whether to use it.

import { Guide } from '../components/Guide.tsx'
import { useLeaving } from '../useLeaving.ts'

interface Props {
  name: string // the company on this page
  closest: string // the company to compare it with
  onCompare: () => void
  onClose: () => void // stay on the page
}

export function AskToCompare({ name, closest, onCompare, onClose }: Props) {
  const { leaving, leave } = useLeaving()
  return (
    <Guide
      label="Compare two companies"
      focus="compare"
      step="compare"
      number={1}
      total={1}
      leaving={leaving}
      write={() => (
        <>
          <h2>Want to compare it?</h2>
          <p>
            See {name} and {closest} side by side. It’s easier to judge a company next to another one. You can always find this link under
            the price.
          </p>
        </>
      )}
      onSkip={() => leave(onClose)}
      ending={
        <>
          <button className="guide-quiet" onClick={() => leave(onClose)}>
            Not now
          </button>
          <button onClick={onCompare}>Compare them</button>
        </>
      }
    />
  )
}
