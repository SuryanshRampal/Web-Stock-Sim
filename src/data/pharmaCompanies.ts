// The two medicine companies. Suno is the bigger one, and sells new medicines of its own in
// the US. Cypla depends more on India, and on copies of older medicines. Each game changes
// them a little and gives each one a new hidden story.

export interface PharmaProfile {
  symbol: string
  name: string
  shares: number // crores
  promoters: number // percent of the shares held by the founding group
  // Sales in a quarter, about where the company starts. The US is in millions of dollars,
  // and the rest in crores of rupees.
  india: number
  copies: number // copies of older medicines, sold in the US
  ownNew: number // new medicines that it invented or bought, sold in the US
  elsewhere: number
  research: number // percent of sales that it spends on finding and testing medicines
  payout: number // percent of profit paid as dividends
  customerDays: number // how long customers usually take to pay
  usualPrice: number // what investors normally pay for every ₹1 of its yearly profit
}

export const pharmaProfiles: PharmaProfile[] = [
  {
    symbol: 'SUNOPHARMA', name: 'Suno Pharma', shares: 240, promoters: 54.5, india: 3650, copies: 185, ownNew: 210, elsewhere: 3950,
    research: 6.5, payout: 37, customerDays: 86, usualPrice: 33,
  },
  {
    symbol: 'CYPLA', name: 'Cypla', shares: 81, promoters: 30, india: 2550, copies: 142, ownNew: 38, elsewhere: 1680,
    research: 5.7, payout: 25, customerDays: 70, usualPrice: 28,
  },
]

// Six more that nobody can buy. They are only used for the averages. Half of them are like
// Suno, and half are like Cypla.
export const otherPharmaProfiles: PharmaProfile[] = [0.6, 0.9, 0.4, 0.6, 0.25, 0.4].map((size, i) => {
  const like = pharmaProfiles[i % 2]
  return {
    ...like, symbol: `OTHERPHARMA${i + 1}`, name: `Other medicine company ${i + 1}`, shares: Math.round(like.shares * size),
    india: like.india * size, copies: like.copies * size, ownNew: like.ownNew * size, elsewhere: like.elsewhere * size,
  }
})
