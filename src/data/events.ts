// Everyday news for the companies that don't have accounts yet. Each story moves prices
// once, by about impactPercent, on the day it comes out.
//
// The banks and IT companies aren't in here, because their news comes from their own
// accounts. News about the whole market comes from the economy. Company news stays mild, and bigger bad news
// is only for a whole sector.

import type { Sector } from './stocks.ts'

// An event is one of these two shapes. "type" says which one it is.
export type NewsEvent =
  | { type: 'company'; symbol: string; impactPercent: number; headline: string }
  | { type: 'sector'; sector: Sector; impactPercent: number; headline: string }

export const events: NewsEvent[] = [
  // One company
  { type: 'company', symbol: 'RELIANZ', impactPercent: 2, headline: 'Relianz expands its retail business' },
  { type: 'company', symbol: 'RELIANZ', impactPercent: -2, headline: 'Relianz closes part of a refinery for repairs' },
  { type: 'company', symbol: 'ONGS', impactPercent: 3, headline: 'Oil & Natural Gas Syndicate finds gas off the east coast' },
  { type: 'company', symbol: 'ONGS', impactPercent: -2.5, headline: 'Oil & Natural Gas Syndicate pumps less oil than planned' },
  { type: 'company', symbol: 'SUNOPHARMA', impactPercent: 4, headline: 'Suno Pharma gets US approval for a new drug' },
  { type: 'company', symbol: 'SUNOPHARMA', impactPercent: -3, headline: 'Suno Pharma’s new drug will arrive later than planned' },
  { type: 'company', symbol: 'CYPLA', impactPercent: 3, headline: 'Cypla starts selling a new inhaler in the US' },
  { type: 'company', symbol: 'CYPLA', impactPercent: -2.5, headline: 'Cypla cuts the prices of some of its medicines' },

  // One sector
  { type: 'sector', sector: 'Energy', impactPercent: 3, headline: 'Government lowers tax on oil companies' },
  { type: 'sector', sector: 'Energy', impactPercent: -4, headline: 'Government raises tax on oil companies' },
  { type: 'sector', sector: 'Pharma', impactPercent: 2.5, headline: 'US makes it easier to sell Indian medicines' },
  { type: 'sector', sector: 'Pharma', impactPercent: -3, headline: 'US regulator raises quality concerns at Indian drug plants' },
]
