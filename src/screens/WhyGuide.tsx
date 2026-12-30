// Shows a new player how to read the reasons why a share moved, at the end of a round.

import { Guide } from '../components/Guide.tsx'
import { whySteps, type WhyStep } from '../data/readingSteps.ts'
import { useLeaving } from '../useLeaving.ts'

const words: Record<WhyStep, { title: string; text: string }> = {
  shares: {
    title: 'Look back at one share',
    text: 'This is how far each share moved in the round. Choose one to see what was behind it.',
  },
  parts: {
    title: 'One move, several reasons',
    text: 'The parts add up to the whole move. Look at the whole market first. If it did most of the work, a gain doesn’t show that you chose well, and a loss doesn’t show that you chose badly.',
  },
  none: {
    title: 'Sometimes nobody knows',
    text: 'Prices also move with no news behind them. It happens to real shares all the time, so don’t change your plan for every move.',
  },
}

interface Props {
  step: WhyStep
  onStep: (step: WhyStep) => void
  onClose: () => void
}

export function WhyGuide({ step, onStep, onClose }: Props) {
  const { leaving, leave } = useLeaving()
  const position = whySteps.indexOf(step)
  const last = position === whySteps.length - 1

  return (
    <Guide
      label="How to read why shares moved"
      focus={step}
      step={step}
      number={position + 1}
      total={whySteps.length}
      leaving={leaving}
      write={(name) => (
        <>
          <h2>{words[name].title}</h2>
          <p>{words[name].text}</p>
        </>
      )}
      onNext={last ? undefined : () => onStep(whySteps[position + 1])}
      onBack={position > 0 && !last ? () => onStep(whySteps[position - 1]) : undefined}
      onSkip={() => leave(onClose)}
      ending={last && <button onClick={() => leave(onClose)}>Got it</button>}
    />
  )
}
