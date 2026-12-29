// Walks a new player through a company's page, one part at a time. It explains what this
// company's own numbers mean, but never says whether to buy.

import { Guide } from '../components/Guide.tsx'
import { readingSteps, type ReadingStep } from '../data/readingSteps.ts'
import { dateOfDay } from '../engine/calendar.ts'
import type { Company } from '../engine/company.ts'
import { comingEvents, surprise } from '../engine/companyNews.ts'
import type { Share } from '../engine/shareMarket.ts'
import type { otherCompanies, ShareRatios } from '../engine/shareRatios.ts'
import type { World } from '../engine/world.ts'
import { rupees } from '../files/pages.ts'
import { useLeaving } from '../useLeaving.ts'

const RESULTS_SHOWN = 6 // the table on the page shows this many quarters
const longDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' })

interface Facts {
  company: Company
  share: Share
  facts: ShareRatios
  others: ReturnType<typeof otherCompanies>
  othersName: string // such as "Other banks"
  world: World
}

interface Props extends Facts {
  step: ReadingStep
  onStep: (step: ReadingStep) => void
  onClose: () => void // stay on the page
  onDone: () => void // go back to the desk
}

export function CompanyGuide({ step, onStep, onClose, onDone, ...facts }: Props) {
  const { leaving, leave } = useLeaving()
  const position = readingSteps.indexOf(step)
  const last = step === 'decide'

  return (
    <Guide
      label="How to read this page"
      focus={step}
      step={step}
      number={position + 1}
      total={readingSteps.length}
      leaving={leaving}
      write={(name) => <Words step={name} {...facts} />}
      onNext={last ? undefined : () => onStep(readingSteps[position + 1])}
      onBack={position > 0 && !last ? () => onStep(readingSteps[position - 1]) : undefined}
      onSkip={() => leave(onClose)}
      ending={last && (
        <>
          <button className="guide-quiet" onClick={() => leave(onClose)}>
            Keep reading
          </button>
          <button onClick={onDone}>Back to trading</button>
        </>
      )}
    />
  )
}

function Words({ step, company, share, facts, others, othersName, world }: Facts & { step: ReadingStep }) {
  switch (step) {
    case 'risk': {
      const { beta } = facts
      const size = beta > 1.1 ? 'more than the market' : beta < 0.9 ? 'less than the market' : 'about as much as the market'
      return (
        <>
          <h2>See how much it moves</h2>
          <p>
            In the last year, one share has cost as little as ₹{rupees(facts.low)} and as much as ₹{rupees(facts.high)}. Beta shows how
            strongly it follows the whole market. This one usually moves {size}, both up and down.
          </p>
        </>
      )
    }
    case 'pay': return (
      <>
        <h2>Is the price high or low?</h2>
        <p>{payWords(facts.priceToEarnings, others.priceToEarnings, othersName)}</p>
      </>
    )
    case 'get': return (
      <>
        <h2>What do you get for it?</h2>
        <p>{getWords(facts.returnOnEquity, others.returnOnEquity, othersName)}</p>
      </>
    )
    case 'results': {
      const newest = company.quarters.length - 1
      const surprises = Array.from({ length: RESULTS_SHOWN }, (_, i) =>
        surprise(company.quarters[newest - i].profit, share.forecasts[newest - i]))
      const count = (kind: (typeof surprises)[number]) => surprises.filter((item) => item === kind).length
      return (
        <>
          <h2>Did it surprise people?</h2>
          <p>
            Compare Expected with Profit. Of the last {RESULTS_SHOWN} quarters, {count('beat') || 'none'} went clearly better than expected and{' '}
            {count('missed') || 'none'} clearly worse. Prices react to the surprise, so a good profit can still disappoint.
          </p>
        </>
      )
    }
    case 'reports': return (
      <>
        <h2>Read it in its own words</h2>
        <p>
          These are the company’s own reports. The annual report has a letter from its boss, three years of accounts and a page on what could
          go wrong. Open it now, or come back later.
        </p>
      </>
    )
    case 'events': {
      const next = comingEvents(world, company.symbol).find((event) => event.type === 'results')!
      return (
        <>
          <h2>Know what’s coming</h2>
          <p>
            The next results are due on {longDate.format(dateOfDay(next.day))}. The price can jump or drop after them, and nobody knows which.
            Decide before then how much you could bear to lose.
          </p>
        </>
      )
    }
    case 'decide': return (
      <>
        <h2>Now make up your own mind</h2>
        <ul>
          <li>Is the price fair, next to {lowerFirst(othersName)}?</li>
          <li>Is the business doing better or worse?</li>
          <li>What could go wrong, and how much could you lose?</li>
        </ul>
        <p>Nobody can be sure, so don’t put all your money in one company.</p>
      </>
    )
  }
}

const lowerFirst = (text: string) => text[0].toLowerCase() + text.slice(1)

// Compares the profit on every ₹100 of its own money (ROE) with similar companies.
function getWords(own: number, others: number, othersName: string): string {
  const made = (amount: number) => `${amount < 0 ? 'lost' : 'made'} ₹${rupees(Math.abs(amount))}`
  const start = `It ${made(own)} on every ₹100 of its own money. That is its ROE. ${othersName} ${made(others)}.`
  if (Math.abs(own - others) < Math.abs(others) * 0.05) return `${start} That is about the same.`
  if (own > others) return `${start} Earning more is a reason people may pay a higher price.`
  return `${start} Earning less is a reason people may want a lower price.`
}

// Compares the P/E with the one of similar companies. It is null after a year with a loss.
function payWords(own: number | null, others: number | null, othersName: string): string {
  if (own === null) return 'It made a loss in the last year, so P/E can’t tell you anything. Look at how long it might take to make a profit again.'
  const start = `You pay ₹${own.toFixed(1)} for every ₹1 of its yearly profit. That is its P/E.`
  if (others === null) return `${start} ${othersName} made a loss, so there is nothing to compare it with.`
  const compared = `${othersName} cost ₹${others.toFixed(1)}.`
  if (own > others * 1.05) return `${start} ${compared} Paying more means people expect more from this one, so it has further to fall if it disappoints.`
  if (own < others * 0.95) return `${start} ${compared} Cheaper can mean a bargain, or that people see trouble ahead. The next parts help you tell.`
  return `${start} ${compared} That is about the same, so look at what else is different.`
}
