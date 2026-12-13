// The news events. Each one makes prices jump once, by impactPercent.
// Company news stays mild. Big bad news is only for a sector or the whole market.

import type { Sector } from './stocks.ts'

// An event is one of these three shapes. "type" says which one it is.
export type NewsEvent =
  | { type: 'company'; symbol: string; impactPercent: number; headline: string }
  | { type: 'sector'; sector: Sector; impactPercent: number; headline: string }
  | { type: 'market'; impactPercent: number; headline: string }

export const events: NewsEvent[] = [
  // One company
  { type: 'company', symbol: 'TRCS', impactPercent: 3, headline: 'TRCS wins a large multi-year deal' },
  { type: 'company', symbol: 'HDBCBANK', impactPercent: 2.5, headline: 'HDBC Bank adds more savings customers than its rivals' },
  { type: 'company', symbol: 'SUNOPHARMA', impactPercent: 4, headline: 'Suno Pharma gets US approval for a new drug' },
  { type: 'company', symbol: 'RELIANZ', impactPercent: 2, headline: 'Relianz expands its retail business' },
  { type: 'company', symbol: 'INFX', impactPercent: -4, headline: 'Infosyx lowers its revenue growth forecast' },
  { type: 'company', symbol: 'ICIDIBANK', impactPercent: -3, headline: "ICIDI Bank's mobile app stops working for a day" },

  // One sector
  { type: 'sector', sector: 'IT', impactPercent: 2, headline: 'Weaker rupee helps IT exporters' },
  { type: 'sector', sector: 'IT', impactPercent: -4, headline: 'US clients cut spending on IT services' },
  { type: 'sector', sector: 'Banking', impactPercent: 2.5, headline: 'RBI cuts the repo rate by 0.25%' },
  { type: 'sector', sector: 'Banking', impactPercent: -4, headline: 'Bad loans rise across banks' },
  { type: 'sector', sector: 'Energy', impactPercent: 3, headline: 'Global crude oil prices jump' },
  { type: 'sector', sector: 'Energy', impactPercent: -4, headline: 'Government raises tax on oil companies' },
  { type: 'sector', sector: 'Pharma', impactPercent: -3, headline: 'US regulator raises quality concerns at Indian drug plants' },

  // The whole market
  { type: 'market', impactPercent: 1.5, headline: 'Foreign investors buy Indian shares heavily' },
  { type: 'market', impactPercent: 2, headline: 'Union Budget cheers investors' },
  { type: 'market', impactPercent: 5, headline: 'Government cuts the corporate tax rate' },
  { type: 'market', impactPercent: -1.5, headline: 'Foreign investors sell Indian shares heavily' },
  { type: 'market', impactPercent: -2, headline: 'Global markets fall on US interest rate fears' },
  { type: 'market', impactPercent: -5, headline: 'Election result surprises the market' },
  { type: 'market', impactPercent: -10, headline: 'Pandemic fears cause panic selling' },
]
