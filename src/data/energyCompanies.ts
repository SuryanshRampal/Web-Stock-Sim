// The two energy companies. They are very different. One pumps oil and gas out of the
// ground. The other is a group that turns oil into fuel, and also runs a phone network and
// shops. Each game changes them a little and gives each one a new hidden story.

export interface EnergyProfile {
  symbol: string
  name: string
  shares: number // crores
  size: number // 1 is as big as the company the player can buy
  promoters: number // percent of the shares held by the founding group or the government
}

export const groupProfiles: EnergyProfile[] = [
  { symbol: 'RELIANZ', name: 'Relianz Industries', shares: 1353, size: 1, promoters: 50 },
]
export const oilProfiles: EnergyProfile[] = [
  { symbol: 'ONGS', name: 'Oil & Natural Gas Syndicate', shares: 1258, size: 1, promoters: 59 },
]

// Six more of each that nobody can buy. They are only used for the averages.
const SIZES = [0.5, 0.35, 0.25, 0.18, 0.13, 0.1]
export const otherGroupProfiles: EnergyProfile[] = SIZES.map((size, i) => ({
  symbol: `OTHERGROUP${i + 1}`, name: `Other group ${i + 1}`, shares: Math.round(1353 * size), size, promoters: 50,
}))
export const otherOilProfiles: EnergyProfile[] = SIZES.map((size, i) => ({
  symbol: `OTHEROIL${i + 1}`, name: `Other oil producer ${i + 1}`, shares: Math.round(1258 * size), size, promoters: 55,
}))
