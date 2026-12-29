// Helps a new player choose a company to read about, on the real trading desk. It explains
// each kind of business and what can hurt it, but never says which one is better.

import { Guide } from '../components/Guide.tsx'
import { stocks } from '../data/stocks.ts'
import type { Kind } from '../engine/company.ts'
import type { World } from '../engine/world.ts'
import { useLeaving } from '../useLeaving.ts'

// How each kind of company earns its money, and what can go wrong.
const businesses: Record<Kind, { earns: string; risk: string }> = {
  bank: {
    earns: 'is a bank. It lends out savers’ money and charges more interest than it pays them.',
    risk: 'People may not pay their loans back.',
  },
  it: {
    earns: 'builds and runs computer systems for other companies, mostly abroad.',
    risk: 'Those companies may spend less, or the dollars they pay in may lose value.',
  },
  group: {
    earns: 'is several businesses in one: fuel, phones and shops.',
    risk: 'Its fuel business depends on oil prices, and growing costs a lot of money.',
  },
  oil: {
    earns: 'finds oil and gas and sells them at about the world price.',
    risk: 'When oil gets cheaper, its profit falls quickly.',
  },
  pharma: {
    earns: 'makes medicines and sells them in India and abroad.',
    risk: 'Research can fail, and other countries can make their rules stricter.',
  },
}

interface Props {
  symbol: string | null // the company chosen so far
  world: World
  onRead: () => void
  onBack: () => void
  onClose: () => void
}

export function ChooseGuide({ symbol, world, onRead, onBack, onClose }: Props) {
  const { leaving, leave } = useLeaving()
  const step = symbol ? 'read' : 'choose'

  return (
    <Guide
      label="Choosing a company"
      focus="shares"
      step={step}
      number={symbol ? 2 : 1}
      total={2}
      leaving={leaving}
      write={(name) => (name === 'read' && symbol ? <Business symbol={symbol} world={world} /> : <Choose />)}
      onNext={symbol ? onRead : undefined}
      nextLabel="Read about it"
      onBack={symbol ? onBack : undefined}
      onSkip={() => leave(onClose)}
    />
  )
}

function Choose() {
  return (
    <>
      <h2>Choose one to read about</h2>
      <p>This is your real round. Start with a business you can picture. A price that rose today isn’t a reason to buy.</p>
    </>
  )
}

function Business({ symbol, world }: { symbol: string; world: World }) {
  const { name } = stocks.find((stock) => stock.symbol === symbol)!
  const { kind } = world.now.companies.find((company) => company.symbol === symbol)!
  return (
    <>
      <h2>How it makes money</h2>
      <p>
        {name} {businesses[kind].earns}
      </p>
      <p>What can go wrong: {businesses[kind].risk}</p>
    </>
  )
}
