// Everything the public knows about one company: its price, its fundamentals, the events
// that are coming up, and its news. The price is always the one on the trading desk.

import { useEffect, useState, type ReactNode } from 'react'
import { Change } from '../components/Change.tsx'
import { ReportReader, type BankFile } from '../components/ReportReader.tsx'
import { ShareChart } from '../components/ShareChart.tsx'
import { bankLooks } from '../data/bankLooks.ts'
import { events } from '../data/events.ts'
import type { Bank, Owners } from '../engine/bank.ts'
import { dateOfDay } from '../engine/calendar.ts'
import { comingEvents, pastEvents, pastNews, type CompanyEvent } from '../engine/companyNews.ts'
import { DAYS_PER_QUARTER, type Share } from '../engine/shareMarket.ts'
import { otherBanks, shareRatios, type ShareRatios } from '../engine/shareRatios.ts'
import { isWeekend, worldOn } from '../engine/today.ts'
import { makeReport } from '../files/bankLetters.ts'
import { annualName, annualReport, crore, quarterlyResult, quarterName, rupees, type Look } from '../files/bankPages.ts'
import type { RoundControls } from '../useRound.ts'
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
  const started = market.tick > 0
  const world = worldOn(market.opening.day)
  const [file, setFile] = useState<BankFile | null>(null)

  const position = world.now.banks.findIndex((item) => item.symbol === symbol)
  const bank = world.now.banks[position]
  const share = world.market.shares[position]
  const livePrice = started ? market.prices[symbol] : undefined
  const facts = shareRatios(world, symbol, livePrice)

  const reading = file !== null
  useEffect(() => {
    function jump(event: KeyboardEvent) {
      if (reading || event.metaKey || event.ctrlKey || event.altKey) return
      const section = sections.find(({ key }) => key === event.key.toUpperCase())
      if (section) goTo(section.id)
    }
    window.addEventListener('keydown', jump)
    return () => window.removeEventListener('keydown', jump)
  }, [reading])

  // A file is only written when somebody opens it.
  const look = bankLooks[symbol]
  function openAnnual(year: number) {
    const report = makeReport(bank, world.now.economy, look, year)
    setFile({ title: `${bank.name}, annual report ${annualName(year)}`, look, pages: annualReport(report, year) })
  }
  function openResults(quarter: number) {
    const report = makeReport(bank, world.now.economy, look, newestYear(bank))
    setFile({ title: `${bank.name}, results for ${nameOf(quarter)}`, look, pages: quarterlyResult(report, quarter) })
  }
  const open: OpenFile = { annual: openAnnual, results: openResults }

  return (
    <div className="company">
      <header className="company-bar">
        <a className="company-paper" href="#">
          The Dalal Street Post
        </a>
        <p>Simulated company, for learning only</p>
        <a className="company-back" href="#desk">
          Back to trading
        </a>
      </header>

      <main>
        <div className="company-title" id="price">
          <h1>{bank.name}</h1>
          <div className="company-price">
            <p>
              ₹{rupees(facts.price)} <Change percent={facts.change} />
            </p>
            <PriceStatus round={round} />
          </div>
        </div>

        <nav className="company-nav" aria-label="Parts of this page">
          {sections.map(({ id, name, key }) => (
            <button key={id} aria-keyshortcuts={key} onClick={() => goTo(id)}>
              {name} <kbd>{key}</kbd>
            </button>
          ))}
        </nav>

        <section className="company-columns" aria-label="Share price">
          <ShareChart name={bank.name} closes={share.prices} livePrice={livePrice} />
          <Facts facts={facts} />
        </section>

        <section id="fundamentals" aria-labelledby="fundamentals-title">
          <h2 className="company-heading" id="fundamentals-title">
            Fundamentals
          </h2>
          <Ratios facts={facts} others={otherBanks(world)} />
          <div className="company-columns">
            <Results bank={bank} share={share} />
            <Files bank={bank} open={open} />
          </div>
          <OwnersList owners={bank.owners} />
        </section>

        <section id="events" aria-labelledby="events-title">
          <h2 className="company-heading" id="events-title">
            Events
          </h2>
          <div className="company-halves">
            <EventTable title="Coming up" events={comingEvents(world)} />
            <EventTable title="Already happened" events={pastEvents(world, symbol)} open={open} />
          </div>
        </section>

        <section id="news" aria-labelledby="news-title">
          <h2 className="company-heading" id="news-title">
            News
          </h2>
          <News symbol={symbol} round={round} />
        </section>
      </main>

      {file && <ReportReader file={file} onClose={() => setFile(null)} />}
    </div>
  )
}

// Says which price this is, and whether the market is open. In the game, the market is
// open while a round is being played.
function PriceStatus({ round }: { round: RoundControls }) {
  const { tick, opening } = round.game.market
  const lastClose = fullDate.format(dateOfDay(opening.day))
  if (round.over) {
    return <Status open={false} title="Market closed" detail="Final price in your round" />
  }
  if (tick > 0) {
    const detail = round.running ? 'Current price' : `Current price, waiting at tick ${tick} while you read`
    return <Status open title="Market open" detail={detail} />
  }
  return (
    <Status
      open={false}
      title={isWeekend() ? 'Market closed for the weekend' : 'Market closed until you start trading'}
      detail={`Last closing price, ${lastClose}`}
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

const newestYear = (bank: Bank) => Math.floor(bank.quarters.length / 4) - 1
const nameOf = (quarter: number) => quarterName(quarter).replace('-', ' ')

// ---------- Under the chart ----------

function Facts({ facts }: { facts: ShareRatios }) {
  const { low, high, price, marketValue, beta } = facts
  return (
    <dl className="company-facts">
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
    </dl>
  )
}

// ---------- The bank's files ----------

function Files({ bank, open }: { bank: Bank; open: OpenFile }) {
  const look = bankLooks[bank.symbol]
  const year = newestYear(bank)
  const quarters = Array.from({ length: 8 }, (_, i) => bank.quarters.length - 1 - i)
  return (
    <div className="company-files">
      <h3>The bank’s own reports</h3>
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

// The bank's symbol comes from our own bankLooks.ts, so it is safe to put on the page as it is.
function Mark({ look }: { look: Look }) {
  return <svg viewBox="0 0 20 20" aria-hidden="true" dangerouslySetInnerHTML={{ __html: look.mark }} />
}

// ---------- Ratios ----------

interface Ratio {
  name: string
  value: string
  others: string // the average of the other banks
  meaning: ReactNode
}

const times = (value: number) => value.toFixed(1)
const percent = (value: number) => `${value.toFixed(2)}%`

function Ratios({ facts, others }: { facts: ShareRatios; others: ReturnType<typeof otherBanks> }) {
  const pay: Ratio[] = [
    {
      name: 'Price to earnings (P/E)',
      value: facts.priceToEarnings ? times(facts.priceToEarnings) : 'None',
      others: others.priceToEarnings ? times(others.priceToEarnings) : 'None',
      meaning: facts.priceToEarnings
        ? `You pay ₹${times(facts.priceToEarnings)} for every ₹1 of profit it made in the last year.`
        : 'The bank made a loss in the last year, so there is no profit to compare the price with.',
    },
    {
      name: 'Price to book (P/B)',
      value: times(facts.priceToBook),
      others: times(others.priceToBook),
      meaning: `You pay ₹${times(facts.priceToBook)} for every ₹1 of the bank’s own money.`,
    },
    {
      name: 'Dividend yield',
      value: percent(facts.dividendYield),
      others: percent(others.dividendYield),
      meaning: facts.dividend > 0
        ? `Its newest dividend is ₹${rupees(facts.dividend)} a share. That is ₹${rupees(facts.dividendYield)} for every ₹100 of shares.`
        : 'The bank isn’t paying a dividend this year.',
    },
  ]
  const get: Ratio[] = [
    {
      name: 'Return on equity (ROE)',
      value: percent(facts.returnOnEquity),
      others: percent(others.returnOnEquity),
      meaning: `It made ₹${rupees(facts.returnOnEquity)} of profit in the last year on every ₹100 of its own money.`,
    },
    {
      name: 'Lending margin (NIM)',
      value: percent(facts.margin),
      others: percent(others.margin),
      meaning: `After paying savers, it kept ₹${rupees(facts.margin)} of interest on every ₹100 it lent or invested.`,
    },
    {
      name: 'Bad loans (gross NPA)',
      value: percent(facts.badLoans),
      others: percent(others.badLoans),
      meaning: `Of every ₹100 it has lent, ₹${rupees(facts.badLoans)} is officially counted as bad.`,
    },
  ]
  return (
    <div className="company-ratios">
      <RatioTable title="What you pay" ratios={pay} />
      <RatioTable title="What you get" ratios={get} />
      <p className="company-note">
        Earnings were ₹{rupees(facts.eps)} a share in the last year (EPS), and the bank’s own money is ₹{rupees(facts.bookValue)} a
        share (book value). “Other banks” is the average of six more simulated banks.
      </p>
    </div>
  )
}

function RatioTable({ title, ratios }: { title: string; ratios: Ratio[] }) {
  return (
    <table>
      <caption>{title}</caption>
      <thead>
        <tr>
          <th scope="col">Ratio</th>
          <th scope="col">This bank</th>
          <th scope="col">Other banks</th>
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

function Results({ bank, share }: { bank: Bank; share: Share }) {
  const next = bank.quarters.length // the quarter that isn't over yet
  const shown = Array.from({ length: 6 }, (_, i) => next - 1 - i)
  return (
    <div className="company-results">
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
            const { profit } = bank.quarters[index]
            const yearAgo = bank.quarters[index - 4].profit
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
  ['promoters', 'Promoters (the founding group)'],
  ['foreign', 'Foreign investors'],
  ['indianFunds', 'Indian mutual funds and insurers'],
  ['public', 'The public and others'],
]

function OwnersList({ owners }: { owners: Owners[] }) {
  const now = owners.at(-1)!
  const yearAgo = owners.at(-5)!
  return (
    <div className="company-owners">
      <h3>Who owns it</h3>
      <dl>
        {ownerNames.map(([key, name]) => (
          <div key={key}>
            <dt>{name}</dt>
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

function EventTable({ title, events, open }: { title: string; events: CompanyEvent[]; open?: OpenFile }) {
  return (
    <div>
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
        Dividend of ₹{rupees(event.rupees)} a share paid, for {annualName(event.year)}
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

// Which headlines on the trading desk matter to this company?
function matters(headline: string, symbol: string): boolean {
  const event = events.find((item) => item.headline === headline)
  if (!event) return false
  if (event.type === 'company') return event.symbol === symbol
  return event.type === 'market' || event.sector === 'Banking'
}

function News({ symbol, round }: { symbol: string; round: RoundControls }) {
  const { market } = round.game
  const live = market.news.filter((item) => matters(item.headline, symbol))
  return (
    <ul className="company-list company-news">
      {live.map((item, i) => (
        <li key={`live ${live.length - i}`}>
          <time>In your round, tick {item.tick}</time>
          <p>{item.headline}</p>
        </li>
      ))}
      {pastNews(worldOn(market.opening.day), symbol, 12).map(({ day, headline, about, reaction }) => (
        <li key={`${day} ${headline}`}>
          <time>{shortDate.format(dateOfDay(day))}</time>
          <p>{headline}</p>
          {reaction !== null && (
            <span className="company-note">
              {about === 'company' ? 'Its share price' : 'The whole market'} then moved <Change percent={reaction} />
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}
