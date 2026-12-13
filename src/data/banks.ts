// The two banks. Their size is only a starting point. Each game changes it a little,
// and gives each bank a new hidden story.

export interface BankProfile {
  symbol: string
  name: string
  shares: number // crores
  loans: number // crores of rupees, about where the bank starts
}

export const bankProfiles: BankProfile[] = [
  { symbol: 'HDBCBANK', name: 'HDBC Bank', shares: 255, loans: 470000 },
  { symbol: 'ICIDIBANK', name: 'ICIDI Bank', shares: 142, loans: 265000 },
]

// Six more banks that nobody can buy. They are only used for the "other banks" average.
export const otherBankProfiles: BankProfile[] = [380000, 310000, 240000, 180000, 130000, 90000].map((loans, i) => ({
  symbol: `OTHER${i + 1}`, name: `Other bank ${i + 1}`, shares: Math.round(loans / 1850), loans,
}))
