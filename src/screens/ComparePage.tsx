// Two companies side by side. It asks plain questions about both, and leaves the choice to
// the player: there is no score and no winner.

import { Change } from '../components/Change.tsx'
import { PageBar } from '../components/PageBar.tsx'
import { RupeeChart } from '../components/RupeeChart.tsx'
import { useChartReader } from '../components/useChartReader.ts'
import { compareSteps, type CompareStep } from '../data/readingSteps.ts'
import { stocks } from '../data/stocks.ts'
import { dateOfDay } from '../engine/calendar.ts'
import { compareTwo, type Question } from '../engine/compare.ts'
import { shortName } from '../engine/companyNews.ts'
import { getDay } from '../engine/market.ts'
import { shareRatios } from '../engine/shareRatios.ts'
import { worldOn } from '../engine/today.ts'
import { rupees } from '../files/pages.ts'
import { usePageGuide, type Part } from '../usePageGuide.ts'
import type { RoundControls } from '../useRound.ts'
import { CompareGuide } from './CompareGuide.tsx'
import './ComparePage.css'
import './CompanyPage.css'

const longDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const stockOf = (symbol: string) => stocks.find((stock) => stock.symbol === symbol)!

export function ComparePage({ first, second, round }: { first: string; second: string; round: RoundControls }) {
  const { market } = round.game
  const day = getDay(market)
  const world = worldOn(market.game, day)
  const { worth, questions } = compareTwo(world, first, second)
  const names: Names = [shortName(stockOf(first)), shortName(stockOf(second))]
  const { step, guided, setStep, close, part } = usePageGuide<CompareStep>('comparing', compareSteps[0])
  const [growth, fall, pay, earn, surprise, both] = questions

  // Changing a company changes the address, but the Back button still leaves the page.
  const show = (a: string, b: string) => window.location.replace(`#compare/${a}/${b}`)

  const side = (symbol: string, other: string, label: string, onChange: (symbol: string) => void) => (
    <Side symbol={symbol} other={other} label={label} onChange={onChange} facts={shareRatios(world, symbol)} />
  )

  return (
    <div className={`company compare ${guided ? 'guided' : ''}`}>
      <PageBar about="Simulated companies" guided={guided} onGuide={() => setStep(compareSteps[0])} />
      <main>
        <div className="compare-pair" {...part('pair')}>
          <div className="compare-title">
            <h1>Side by side</h1>
            <p className="company-note">Prices on {longDate.format(dateOfDay(day))}</p>
          </div>
          {side(first, second, 'First company', (symbol) => show(symbol, second))}
          {side(second, first, 'Second company', (symbol) => show(first, symbol))}
        </div>

        <Growth question={growth} names={names} worth={worth} lastDay={day} part={part('growth')} />
        <div {...part('fall')}>
          <Row question={fall} names={names} />
        </div>
        <div {...part('worth')}>
          <Row question={pay} names={names} />
          <Row question={earn} names={names} />
        </div>
        <div {...part('surprise')}>
          <Row question={surprise} names={names} />
        </div>
        <div {...part('both')}>
          <Row question={both} />
        </div>
      </main>

      {step && (
        <CompareGuide
          step={step}
          onStep={setStep}
          onClose={close}
          onDone={() => {
            close()
            window.location.hash = 'desk'
          }}
        />
      )}
    </div>
  )
}

type Names = [string, string]

interface SideProps {
  symbol: string
  other: string // already chosen on the other side, so it can't be chosen here
  label: string
  facts: ReturnType<typeof shareRatios>
  onChange: (symbol: string) => void
}

function Side({ symbol, other, label, facts, onChange }: SideProps) {
  return (
    <div className="compare-side">
      <span className="compare-select">
        <select aria-label={label} value={symbol} onChange={(event) => onChange(event.target.value)}>
          {stocks.filter((stock) => stock.symbol !== other).map((stock) => (
            <option key={stock.symbol} value={stock.symbol}>
              {shortName(stock)}
            </option>
          ))}
        </select>
      </span>
      <p>
        ₹{rupees(facts.price)} <Change percent={facts.change} />
      </p>
      <a className="company-link" href={`#company/${symbol}`}>
        Read about it
      </a>
    </div>
  )
}

// One question, with an answer for each company. Without names, the answers are about both.
function Row({ question, names }: { question: Question; names?: Names }) {
  return (
    <section className="compare-row" aria-label={question.title}>
      <h2>{question.title}</h2>
      {question.answers.map(({ value, note }, i) => (
        <div className="compare-answer" key={i}>
          {names && <p className="compare-name">{names[i]}</p>}
          <p className="compare-value">{value}</p>
          <p className="company-note">{note}</p>
        </div>
      ))}
      <p className="compare-meaning">{question.meaning}</p>
    </section>
  )
}

interface GrowthProps {
  question: Question
  names: Names
  worth: readonly [number[], number[]]
  lastDay: number
  part: Part
}

// The first question also has a chart. While it is being read, the answers show that day.
function Growth({ question, names, worth, lastDay, part }: GrowthProps) {
  const last = worth[0].length - 1
  const reader = useChartReader(last)
  const firstDay = lastDay - last
  const date = shortDate.format(dateOfDay(firstDay + reader.reading))
  const amounts = worth.map((values) => `₹${values[reader.reading].toFixed(2)}`)
  return (
    <section className="compare-row with-chart" aria-label={question.title} {...part}>
      <h2>{question.title}</h2>
      {question.answers.map(({ note }, i) => (
        <div className="compare-answer" key={i}>
          <p className={`compare-name line ${i ? 'second' : ''}`}>{names[i]}</p>
          <p className="compare-value">{amounts[i]}</p>
          <p className="company-note">{reader.isReading ? `on ${date}` : note}</p>
        </div>
      ))}
      <p className="compare-meaning">{question.meaning}</p>
      <RupeeChart
        worth={worth}
        firstDay={firstDay}
        label={`What ₹100 in ${names[0]} and in ${names[1]} became, day by day`}
        valueText={`${names[0]} ${amounts[0]}, ${names[1]} ${amounts[1]}, on ${date}`}
        reader={reader}
      />
    </section>
  )
}
