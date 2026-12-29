// Shows a new player how to compare two companies fairly.

import { Guide } from '../components/Guide.tsx'
import { compareSteps, type CompareStep } from '../data/readingSteps.ts'
import { useLeaving } from '../useLeaving.ts'

const words: Record<CompareStep, { title: string; text: string }> = {
  pair: {
    title: 'Compare like with like',
    text: 'Two companies in the same business are the fairest to compare. Tap a name to change it.',
  },
  growth: {
    title: 'Look at the whole way',
    text: 'Both lines start at ₹100. See how far each one dropped on the way, not only where it ended. Last year’s winner may not win again.',
  },
  worth: {
    title: 'Price and quality go together',
    text: 'A company that earns more often costs more. When one earns more but doesn’t cost more, find out why before you call it a bargain.',
  },
  both: {
    title: 'You don’t have to pick one',
    text: 'If two shares often fall together, owning both doesn’t protect you much. Companies in different businesses usually spread your risk better.',
  },
}

interface Props {
  step: CompareStep
  onStep: (step: CompareStep) => void
  onClose: () => void // stay on the page
  onDone: () => void // go back to the desk
}

export function CompareGuide({ step, onStep, onClose, onDone }: Props) {
  const { leaving, leave } = useLeaving()
  const position = compareSteps.indexOf(step)
  const last = position === compareSteps.length - 1

  return (
    <Guide
      label="How to compare two companies"
      focus={step}
      step={step}
      number={position + 1}
      total={compareSteps.length}
      leaving={leaving}
      write={(name) => (
        <>
          <h2>{words[name].title}</h2>
          <p>{words[name].text}</p>
        </>
      )}
      onNext={last ? undefined : () => onStep(compareSteps[position + 1])}
      onBack={position > 0 && !last ? () => onStep(compareSteps[position - 1]) : undefined}
      onSkip={() => leave(onClose)}
      ending={last && (
        <>
          <button className="guide-quiet" onClick={() => leave(onClose)}>
            Keep looking
          </button>
          <button onClick={onDone}>Back to trading</button>
        </>
      )}
    />
  )
}
