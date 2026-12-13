// Who owns a company's shares, and how that changes.

import { wobble, type RandomSource } from './random.ts'

// In percent. The four always add up to 100.
export interface Owners {
  promoters: number
  foreign: number
  indianFunds: number
  public: number
}

// Rounded to one decimal, with the public holding whatever is left.
export function makeOwners(promoters: number, foreign: number, indianFunds: number): Owners {
  const [a, b, c] = [promoters, foreign, indianFunds].map((share) => Math.round(share * 10))
  return { promoters: a / 10, foreign: b / 10, indianFunds: c / 10, public: (1000 - a - b - c) / 10 }
}

// Big investors can only judge what is in the accounts, just like the player. "opinion" is
// above zero when they like what they see. Foreign investors react more, and Indian funds
// often take the other side.
export function moveOwners(last: Owners, opinion: number, random: RandomSource): Owners {
  // The promoters hold their shares for good, so only the rest can change hands.
  const free = 100 - last.promoters
  const move = (opinion * 0.6 + wobble(random, 0.25)) * Math.min(1, free / 60)
  const foreign = limit(last.foreign + move, 8, free * 0.65)
  const indianFunds = limit(last.indianFunds - (foreign - last.foreign) * 0.65 + wobble(random, 0.12), 5, free * 0.4)
  return makeOwners(last.promoters, foreign, indianFunds)
}

const limit = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
