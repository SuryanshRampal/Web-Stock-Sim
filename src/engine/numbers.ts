// Small number helpers that several companies share.

export const limit = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
export const roundToHalf = (value: number) => Math.round(value * 2) / 2
export const roundToTen = (value: number) => Math.round(value / 10) * 10
