// The shares in the game, in the order the trading desk lists them. Each company's own
// accounts decide its price.

export type Sector = 'IT' | 'Banking' | 'Energy' | 'Pharma'

export interface Stock {
  symbol: string
  name: string
  sector: Sector
}

export const stocks: Stock[] = [
  { symbol: 'TRCS', name: 'Tara Consultancy Svcs', sector: 'IT' },
  { symbol: 'INFX', name: 'Infosyx', sector: 'IT' },
  { symbol: 'HDBCBANK', name: 'HDBC Bank', sector: 'Banking' },
  { symbol: 'ICIDIBANK', name: 'ICIDI Bank', sector: 'Banking' },
  { symbol: 'RELIANZ', name: 'Relianz Industries', sector: 'Energy' },
  { symbol: 'ONGS', name: 'Oil & Natural Gas Syndicate', sector: 'Energy' },
  { symbol: 'SUNOPHARMA', name: 'Suno Pharma', sector: 'Pharma' },
  { symbol: 'CYPLA', name: 'Cypla', sector: 'Pharma' },
]

// The other company in the same line of business, which is the fairest one to compare with.
export function closestTo(symbol: string): Stock {
  const { sector } = stocks.find((stock) => stock.symbol === symbol)!
  return stocks.find((stock) => stock.sector === sector && stock.symbol !== symbol)!
}
