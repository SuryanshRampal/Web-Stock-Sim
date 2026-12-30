// Everything the public knows about one company: its price, its fundamentals, the events
// that are coming up, and its news. The price is always the one on the trading desk.

import { useEffect, useState, type ReactNode } from 'react'
import { Change } from '../components/Change.tsx'
import { PageBar } from '../components/PageBar.tsx'
import { ReportReader } from '../components/ReportReader.tsx'
import { ShareChart } from '../components/ShareChart.tsx'
import { kindNames } from '../data/kindNames.ts'
import { looks } from '../data/looks.ts'
import { readingSteps, type ReadingStep } from '../data/readingSteps.ts'
import { closestTo } from '../data/stocks.ts'
import { DAYS_PER_QUARTER, dateOfDay } from '../engine/calendar.ts'
import { comingEvents, pastEvents, pastNews, shortName, SURPRISES_SHOWN, type CompanyEvent } from '../engine/companyNews.ts'
import type { Company } from '../engine/company.ts'
import { daysWithNews, explainDay } from '../engine/dayMoved.ts'
import type { Owners } from '../engine/owners.ts'
import type { Share } from '../engine/shareMarket.ts'
import { otherCompanies, shareRatios, type ShareRatios } from '../engine/shareRatios.ts'
import { getDay } from '../engine/market.ts'
import { isWeekend, worldOn } from '../engine/today.ts'
import type { World } from '../engine/world.ts'
import { annualFile, resultsFile, type CompanyFile } from '../files/companyFiles.ts'
import { annualName, crore, quarterName, rupees, type Look } from '../files/pages.ts'
import { hasSeen, rememberSeen } from '../seenGuides.ts'
import { usePageGuide, type Part } from '../usePageGuide.ts'
import type { RoundControls } from '../useRound.ts'
import { AskToCompare } from './AskToCompare.tsx'
import { CompanyGuide } from './CompanyGuide.tsx'
import { DayMoved } from './DayMoved.tsx'
import './CompanyPage.css'

const fullDate = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const lakhCrore = (amount: number) => `₹${(amount / 100000).toFixed(2)} lakh crore`

// The parts of the page. Each has a button at the top, and a key on the keyboard.
const sections = [
  { id: 'price', name: 'Price', key: 'P' },
  { id: 'fundamentals', name: 'Fundamentals', key: 'F' },
  { id: 'events', name: 'Events', key: 'E' },
  { id: 'news', name: 'News', key: 'N' },
]
const goTo = (id: string) => document.getElementById(id)!.scrollIntoView()

export function CompanyPage({ symbol, round }: { symbol: string; round: RoundControls }) {
  const { market } = round.game
  const world = worldOn(market.game, getDay(market))
  const [file, setFile] = useState<CompanyFile | null>(null)

  const position = world.now.companies.findIndex((item) => item.symbol === symbol)
  const company = world.now.companies[position]
  const share = world.market.shares[position]
  const facts = shareRatios(world, symbol)
  const others = otherCompanies(world, company.kind)
  const closest = closestTo(symbol)
  const compareLink = `#compare/${symbol}/${closest.symbol}`

  // The first visit opens the reading guide, which ends by offering to compare. Someone who
  // has closed that guide before is asked about comparing instead, once.
  const [returning] = useState(() => hasSeen('reading'))
  const { step, guided, setStep, close: closeGuide, part } = usePageGuide<ReadingStep | 'compare'>(
    returning ? 'asking' : 'reading',
    returning ? 'compare' : readingSteps[0],
  )
  // Nobody needs to be asked after they have been offered it, or have found the link.
  function closeOffer() {
    if (guided) closeGuide()
    rememberSeen('asking')
  }
  function compareNow() {
    closeOffer()
    window.location.hash = compareLink
  }

  const reading = file !== null
  useEffect(() => {
    function jump(event: KeyboardEvent) {
      if (reading || guided || event.metaKey || event.ctrlKey || event.altKey) return
      const section = sections.find(({ key }) => key === event.key.toUpperCase())
      if (section) goTo(section.id)
    }
    window.addEventListener('keydown', jump)
    return () => window.removeEventListener('keydown', jump)
  }, [reading, guided])

  // A file is only written when somebody opens it.
  const { economy } = world.now
  const open: OpenFile = {
    annual: (year) => setFile(annualFile(company, economy, year)),
    results: (quarter) => setFile(resultsFile(company, economy, quarter)),
  }

  return (
    <div className={`company ${guided ? 'guided' : ''}`}>
      <PageBar about="Simulated company" guided={guided} onGuide={() => setStep(readingSteps[0])} />

      <main>
        <div className="company-title" id="price" {...part('decide')} inert={guided && step !== 'decide' && step !== 'compare'}>
          <h1>{company.name}</h1>
          <div className="company-price">
            <p>
              ₹{rupees(facts.price)} <Change percent={facts.change} />
            </p>
            <PriceStatus round={round} />
            <a className="company-link" href={compareLink} data-part="compare" onClick={closeOffer}>
              Compare with {closest.name}
            </a>
          </div>
        </div>

        <nav className="company-nav" aria-label="Parts of this page" inert={guided}>
          {sections.map(({ id, name, key }) => (
            <button key={id} aria-keyshortcuts={key} onClick={() => goTo(id)}>
              {name} <kbd>{key}</kbd>
            </button>
          ))}
        </nav>

        <section className="company-columns" aria-label="Share price">
          <div {...part('chart')}>
            <ShareChart
              name={company.name}
              closes={share.prices}
              news={{ days: daysWithNews(world, symbol), explain: (day) => <DayMoved move={explainDay(world, symbol, day)} /> }}
            />
          </div>
          <Facts facts={facts} part={part('risk')} />
        </section>

        <section id="fundamentals" aria-labelledby="fundamentals-title">
          <h2 className="company-heading" id="fundamentals-title">
            Fundamentals
          </h2>
          <Ratios facts={facts} others={others} payPart={part('pay')} getPart={part('get')} />
          <div className="company-columns">
            <Results company={company} share={share} part={part('results')} />
            <Files company={company} open={open} part={part('reports')} />
          </div>
          <OwnersList company={company} />
        </section>

        <section id="events" aria-labelledby="events-title">
          <h2 className="company-heading" id="events-title">
            Events
          </h2>
          <div className="company-halves">
            <EventTable title="Coming up" events={comingEvents(world, symbol)} part={part('events')} />
            <EventTable title="Already happened" events={pastEvents(world, symbol)} open={open} part={part('past events')} />
          </div>
        </section>

        <section id="news" aria-labelledby="news-title">
          <h2 className="company-heading" id="news-title">
            News
          </h2>
          <News world={world} symbol={symbol} />
        </section>
      </main>

      {step === 'compare' && <AskToCompare name={shortName(company)} closest={shortName(closest)} onCompare={compareNow} onClose={closeOffer} />}
      {step && step !== 'compare' && (
        <CompanyGuide
          step={step}
          onStep={setStep}
          company={company}
          share={share}
          facts={facts}
          others={others}
          othersName={`Other ${kindNames[company.kind]}`}
          world={world}
          onClose={step === 'decide' ? closeOffer : closeGuide}
          closest={closest.name}
          onDone={compareNow}
        />
      )}
      {file && <ReportReader file={file} onClose={() => setFile(null)} />}
    </div>
  )
}

// Says which price this is, and whether the market is open. In the game, the market is
// open while a round is being played.
function PriceStatus({ round }: { round: RoundControls }) {
  const { market } = round.game
  const today = fullDate.format(dateOfDay(getDay(market)))
  if (round.over) return <Status open={false} title="Market closed" detail={`Final price in your round, ${today}`} />
  if (round.shutForResults) {
    return <Status open={false} title="Market closed, results are out" detail={`Closing price, ${today}`} />
  }
  if (market.tick > 0) {
    return <Status open title="Market open" detail={`Current price, ${today}${round.running ? '' : '. The clock is stopped'}`} />
  }
  return (
    <Status
      open={false}
      title={isWeekend() ? 'Market closed for the weekend' : 'Market closed until you start trading'}
      detail={`Last closing price, ${today}`}
    />
  )
}

// A filled dot means open, and an empty one means closed.
function Status({ open, title, detail }: { open: boolean; title: string; detail: string }) {
  return (
    <>
      <p className={`company-status ${open ? 'open' : ''}`}>{title}</p>
      <p>{detail}</p>
    </>
  )
}

interface OpenFile {
  annual: (year: number) => void
  results: (quarter: number) => void
}

const newestYear = (company: Company) => Math.floor(company.quarters.length / 4) - 1
const nameOf = (quarter: number) => quarterName(quarter).replace('-', ' ')

// ---------- Under the chart ----------

function Facts({ facts, part }: { facts: ShareRatios; part: Part }) {
  const { low, high, price, marketValue, beta, oil } = facts
  return (
    <dl className="company-facts" {...part}>
      <div>
        <dt>Lowest and highest in a year</dt>
        <dd>
          <span className="company-range">
            {rupees(low)}
            <i>
              <b style={{ left: `${((price - low) / (high - low)) * 100}%` }} />
            </i>
            {rupees(high)}
          </span>
        </dd>
      </div>
      <div>
        <dt>Market value (market cap)</dt>
        <dd>{lakhCrore(marketValue)}</dd>
        <dd className="company-note">The price of every share added together.</dd>
      </div>
      <div>
        <dt>Beta</dt>
        <dd>{beta.toFixed(2)}</dd>
        <dd className="company-note">
          When the whole market moved 1% in a day, this share moved about {beta.toFixed(1)}% on average.
        </dd>
      </div>
      {oil && (
        <div>
          <dt>World oil price</dt>
          <dd>${oil.price.toFixed(2)} a barrel</dd>
          <dd className="company-note">
            That is {Math.abs(oil.change).toFixed(0)}% {oil.change < 0 ? 'lower' : 'higher'} than a year ago.{' '}
            {oil.kind === 'oil' ? 'The company sells its oil at about this price.' : 'The company buys oil and turns it into fuel and plastics.'}
          </dd>
        </div>
      )}
    </dl>
  )
}

// ---------- The company's files ----------

function Files({ company, open, part }: { company: Company; open: OpenFile; part: Part }) {
  const look = looks[company.symbol]
  const year = newestYear(company)
  const quarters = Array.from({ length: 8 }, (_, i) => company.quarters.length - 1 - i)
  return (
    <div className="company-files" {...part}>
      <h3>The company’s own reports</h3>
      <button className="company-cover" style={{ background: look.colour }} onClick={() => open.annual(year)}>
        <Mark look={look} />
        <span className="company-cover-title">Annual report {annualName(year)}</span>
        <span>Eight pages, with three years of accounts. Read it</span>
      </button>
      <h4>Quarterly results</h4>
      <ul>
        {quarters.map((quarter) => (
          <li key={quarter}>
            <button className="company-link" onClick={() => open.results(quarter)}>
              {nameOf(quarter)}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

// The company's symbol comes from our own looks.ts, so it is safe to put on the page as it is.
function Mark({ look }: { look: Look }) {
  return <svg viewBox="0 0 20 20" aria-hidden="true" dangerouslySetInnerHTML={{ __html: look.mark }} />
}

// ---------- Ratios ----------

interface Ratio {
  name: string
  value: string
  others: string // the average of other companies in the same business
  meaning: ReactNode
}

const times = (value: number) => value.toFixed(1)
const percent = (value: number) => `${value.toFixed(2)}%`

// What each kind of news moved.
const whatMoved = { company: 'Its share price', sector: 'Medicine shares', market: 'The whole market' }

type Others = ReturnType<typeof otherCompanies>

// The two ratios that matter most for this kind of company.
function ratiosOfKind(strengths: ShareRatios['strengths'], others: Others): Ratio[] {
  const margin = (meaning: string): Ratio => (
    { name: 'Operating margin', value: percent(strengths.margin), others: percent(others.margin), meaning }
  )
  switch (strengths.kind) {
    case 'bank': return [
      {
        name: 'Lending margin (NIM)',
        value: percent(strengths.margin),
        others: percent(others.margin),
        meaning: `After paying savers, it kept ₹${rupees(strengths.margin)} of interest on every ₹100 it lent or invested.`,
      },
      {
        name: 'Bad loans (gross NPA)',
        value: percent(strengths.badLoans),
        others: percent(others.badLoans),
        meaning: `Of every ₹100 it has lent, ₹${rupees(strengths.badLoans)} is officially counted as bad.`,
      },
    ]
    case 'it': return [
      margin(`After paying its staff and running costs, it kept ₹${rupees(strengths.margin)} of every ₹100 clients paid.`),
      {
        name: 'Revenue growth, in dollars',
        value: percent(strengths.growth),
        others: percent(others.growth),
        meaning: `It did ${percent(Math.abs(strengths.growth))} ${strengths.growth < 0 ? 'less' : 'more'} work for clients than in the year before. Most of them pay in dollars.`,
      },
    ]
    case 'group': return [
      margin(`It kept ₹${rupees(strengths.margin)} of every ₹100 of sales. Fuel and shops sell a lot but keep little of it, and phones keep much more.`),
      {
        name: 'Debt to equity',
        value: percent(strengths.debtToEquity),
        others: percent(others.debtToEquity),
        meaning: `It has borrowed ₹${rupees(strengths.debtToEquity)} for every ₹100 of its own money.`,
      },
    ]
    case 'oil': return [
      margin(`It kept ₹${rupees(strengths.margin)} of every ₹100 of sales. When oil gets cheaper, this falls quickly.`),
      {
        name: 'Years of oil left',
        value: times(strengths.yearsLeft),
        others: times(others.yearsLeft),
        meaning: `The oil and gas it has already found would last ${times(strengths.yearsLeft)} years at this pace. It has to keep finding more.`,
      },
    ]
    case 'pharma': return [
      margin(`It kept ₹${rupees(strengths.margin)} of every ₹100 of medicine it sold. Spending less on research lifts this now, and can hurt it later.`),
      {
        name: 'Spent on research',
        value: percent(strengths.research),
        others: percent(others.research),
        meaning: `Of every ₹100 of sales, it spent ₹${rupees(strengths.research)} on finding and testing new medicines.`,
      },
    ]
  }
}

function Ratios({ facts, others, payPart, getPart }: { facts: ShareRatios; others: Others; payPart: Part; getPart: Part }) {
  const { strengths } = facts
  const othersName = `Other ${kindNames[strengths.kind]}`
  const pay: Ratio[] = [
    {
      name: 'Price to earnings (P/E)',
      value: facts.priceToEarnings ? times(facts.priceToEarnings) : 'None',
      others: others.priceToEarnings ? times(others.priceToEarnings) : 'None',
      meaning: facts.priceToEarnings
        ? `You pay ₹${times(facts.priceToEarnings)} for every ₹1 of profit it made in the last year.`
        : 'It made a loss in the last year, so there is no profit to compare the price with.',
    },
    {
      name: 'Price to book (P/B)',
      value: times(facts.priceToBook),
      others: times(others.priceToBook),
      meaning: `You pay ₹${times(facts.priceToBook)} for every ₹1 of the company’s own money.`,
    },
    {
      name: 'Dividend yield',
      value: percent(facts.dividendYield),
      others: percent(others.dividendYield),
      meaning: facts.dividend > 0
        ? `Its newest dividend is ₹${rupees(facts.dividend)} a share. That is ₹${rupees(facts.dividendYield)} for every ₹100 of shares.`
        : 'It isn’t paying a dividend this year.',
    },
  ]
  const get: Ratio[] = [
    {
      name: 'Return on equity (ROE)',
      value: percent(facts.returnOnEquity),
      others: percent(others.returnOnEquity),
      meaning: `It made ₹${rupees(facts.returnOnEquity)} of profit in the last year on every ₹100 of its own money.`,
    },
    ...ratiosOfKind(strengths, others),
  ]
  return (
    <div className="company-ratios">
      <RatioTable title="What you pay" ratios={pay} othersName={othersName} part={payPart} />
      <RatioTable title="What you get" ratios={get} othersName={othersName} part={getPart} />
      <p className="company-note">
        Earnings were ₹{rupees(facts.eps)} a share in the last year (EPS), and the company’s own money is ₹{rupees(facts.bookValue)} a
        share (book value). “{othersName}” is the average of six more simulated {kindNames[strengths.kind]}.
      </p>
    </div>
  )
}

function RatioTable({ title, ratios, othersName, part }: { title: string; ratios: Ratio[]; othersName: string; part: Part }) {
  return (
    <table {...part}>
      <caption>{title}</caption>
      <thead>
        <tr>
          <th scope="col">Ratio</th>
          <th scope="col">This company</th>
          <th scope="col">{othersName}</th>
        </tr>
      </thead>
      <tbody>
        {ratios.map((ratio) => (
          <tr key={ratio.name}>
            <th scope="row">
              {ratio.name}
              <span className="company-note">{ratio.meaning}</span>
            </th>
            <td className="company-value">{ratio.value}</td>
            <td>{ratio.others}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// ---------- Results against forecasts ----------

function Results({ company, share, part }: { company: Company; share: Share; part: Part }) {
  const next = company.quarters.length // the quarter that isn't over yet
  const shown = Array.from({ length: SURPRISES_SHOWN }, (_, i) => next - 1 - i)
  return (
    <div className="company-results" {...part}>
      <h3>Profit, and what analysts expected</h3>
      <p className="company-note">
        The price already includes what people expect. Results can beat last year and still disappoint.
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">Quarter</th>
            <th scope="col">Expected <span>(₹ crore)</span></th>
            <th scope="col">Profit <span>(₹ crore)</span></th>
            <th scope="col">Against a year ago</th>
            <th scope="col">Share price, next day</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">{nameOf(next)}</th>
            <td>{crore(share.forecasts[next])}</td>
            <td colSpan={3} className="company-note">
              Results are due on {shortDate.format(dateOfDay(next * DAYS_PER_QUARTER))}
            </td>
          </tr>
          {shown.map((index) => {
            const { profit } = company.quarters[index]
            const yearAgo = company.quarters[index - 4].profit
            const before = share.prices[index * DAYS_PER_QUARTER]
            const after = share.prices[index * DAYS_PER_QUARTER + 1] as number | undefined
            return (
              <tr key={index}>
                <th scope="row">{nameOf(index)}</th>
                <td>{crore(share.forecasts[index])}</td>
                <td>{crore(profit)}</td>
                {/* A percentage means nothing when the profit a year ago was a loss. */}
                <td>{yearAgo > 0 ? <Change percent={(profit / yearAgo - 1) * 100} /> : 'A loss then'}</td>
                <td>{after ? <Change percent={(after / before - 1) * 100} /> : 'Not traded yet'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// ---------- Owners ----------

const ownerNames: [keyof Owners, string][] = [
  ['promoters', 'Promoters'],
  ['foreign', 'Foreign investors'],
  ['indianFunds', 'Indian mutual funds and insurers'],
  ['public', 'The public and others'],
]

function OwnersList({ company }: { company: Company }) {
  const { owners, kind } = company
  const promoters = kind === 'oil' ? ' (the government)' : ' (the founding group)'
  const now = owners.at(-1)!
  const yearAgo = owners.at(-5)!
  return (
    <div className="company-owners">
      <h3>Who owns it</h3>
      <dl>
        {ownerNames.map(([key, name]) => (
          <div key={key}>
            <dt>
              {name}
              {key === 'promoters' && promoters}
            </dt>
            <dd>
              {now[key].toFixed(1)}%
              <span className="company-bar-line">
                <i style={{ width: `${now[key]}%` }} />
              </span>
              <span className="company-note">{now[key] === yearAgo[key] ? 'Same a year ago' : `${yearAgo[key].toFixed(1)}% a year ago`}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

// ---------- Events ----------

// Only events that have already happened come with a way to open their reports.
function EventTable({ title, events, open, part }: { title: string; events: CompanyEvent[]; open?: OpenFile; part: Part }) {
  return (
    <div {...part}>
      <h3>{title}</h3>
      <ul className="company-list">
        {events.map((event) => (
          <li key={`${event.day} ${event.type}`}>
            <time>{shortDate.format(dateOfDay(event.day))}</time>
            <EventName event={event} open={open} />
          </li>
        ))}
      </ul>
    </div>
  )
}

// Reports that are already out can be opened from here.
function EventName({ event, open }: { event: CompanyEvent; open?: OpenFile }) {
  if (event.type === 'dividend') {
    return (
      <span>
        Dividend of ₹{rupees(event.rupees)} a share {open ? 'paid' : 'to be paid'}, for {annualName(event.year)}
      </span>
    )
  }
  const annual = event.type === 'annual report'
  const name = annual ? `Annual report ${annualName(event.year)}` : `Results for ${nameOf(event.quarter)}`
  // An annual report compares three years, so the first one that can be opened is for the third year.
  if (!open || (annual && event.year < 2)) return <span>{name}</span>
  return (
    <button className="company-link" onClick={() => (annual ? open.annual(event.year) : open.results(event.quarter))}>
      {name}
    </button>
  )
}

// ---------- News ----------

function News({ world, symbol }: { world: World; symbol: string }) {
  return (
    <ul className="company-list company-news">
      {pastNews(world, symbol, 12).map(({ day, headline, about, reaction }) => (
        <li key={`${day} ${headline}`}>
          <time>{shortDate.format(dateOfDay(day))}</time>
          <p>{headline}</p>
          {reaction !== null && (
            <span className="company-note">
              {whatMoved[about]} then moved <Change percent={reaction} />
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}
