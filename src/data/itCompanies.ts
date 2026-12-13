// The two IT companies. They do technology work for large companies abroad, and are paid
// mostly in dollars. Like the banks, each game changes them a little and gives each one a
// new hidden story.

export interface ItProfile {
  symbol: string
  name: string
  shares: number // crores
  revenue: number // crores of rupees in a year, about where the company starts
  margin: number // operating profit as a percent of revenue, in a normal year
  promoters: number // percent of the shares held by the founding group
}

export const itProfiles: ItProfile[] = [
  { symbol: 'TRCS', name: 'Tara Consultancy Svcs', shares: 185, revenue: 112000, margin: 24.5, promoters: 70 },
  { symbol: 'INFX', name: 'Infosyx', shares: 212, revenue: 73000, margin: 21.5, promoters: 14 },
]

// Six more that nobody can buy. They are only used for the "other IT companies" average.
export const otherItProfiles: ItProfile[] = [60000, 45000, 34000, 24000, 16000, 11000].map((revenue, i) => ({
  symbol: `OTHERIT${i + 1}`, name: `Other IT company ${i + 1}`, shares: Math.round(revenue / 450), revenue,
  margin: 22 - i * 0.8, promoters: 30,
}))
