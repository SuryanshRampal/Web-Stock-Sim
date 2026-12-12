// Random numbers that start from a seed. The same seed always gives the same
// numbers, so a round can be replayed in tests. Math.random() can't do that.

// Anything that stores its place in the random sequence.
export interface RandomSource {
  randomState: number
}

// Returns a number from 0 up to (not including) 1, and moves the source on.
// This is a well-known small generator called mulberry32.
export function nextRandom(source: RandomSource): number {
  source.randomState = (source.randomState + 0x6d2b79f5) | 0
  let mixed = source.randomState
  mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1)
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
  return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
}

// Returns any number between min and max.
export function randomBetween(source: RandomSource, min: number, max: number): number {
  return min + nextRandom(source) * (max - min)
}

// Returns a whole number from min to max, including both ends.
export function randomWhole(source: RandomSource, min: number, max: number): number {
  return min + Math.floor(nextRandom(source) * (max - min + 1))
}
