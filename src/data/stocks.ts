// The stocks in the game. Prices and betas are examples, not real market data.

export type Sector = 'IT' | 'Banking' | 'Energy' | 'Pharma'

export interface Stock {
  symbol: string
  name: string
  sector: Sector
  price: number | null // on 31 March 2026. It is null for companies whose own accounts decide it.
  // How strongly the stock follows the market.
  // 0.6 moves less than the market, 1.4 moves more.
  beta: number
}

export const stocks: Stock[] = [
  { symbol: 'TRCS', name: 'Tara Consultancy Svcs', sector: 'IT', price: null, beta: 0.7 },
  { symbol: 'INFX', name: 'Infosyx', sector: 'IT', price: null, beta: 0.7 },
  { symbol: 'HDBCBANK', name: 'HDBC Bank', sector: 'Banking', price: null, beta: 1.0 },
  { symbol: 'ICIDIBANK', name: 'ICIDI Bank', sector: 'Banking', price: null, beta: 1.4 },
  { symbol: 'RELIANZ', name: 'Relianz Industries', sector: 'Energy', price: 1400, beta: 1.0 },
  { symbol: 'ONGS', name: 'Oil & Natural Gas Syndicate', sector: 'Energy', price: 250, beta: 1.4 },
  { symbol: 'SUNOPHARMA', name: 'Suno Pharma', sector: 'Pharma', price: 1700, beta: 0.6 },
  { symbol: 'CYPLA', name: 'Cypla', sector: 'Pharma', price: 1500, beta: 0.6 },
]
