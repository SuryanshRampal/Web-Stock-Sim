// Turns numbers into text for the screen. Full precision is kept everywhere
// else, and numbers are rounded only here.

// Indian grouping, like 10,00,000.00. The "negative" setting means a tiny loss
// shows as 0.00 and not -0.00.
const twoDecimals = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: 'negative',
})

// Just the number, for tables where "₹" on every row would be clutter.
export function formatNumber(amount: number): string {
  return twoDecimals.format(amount)
}

export function formatRupees(amount: number): string {
  // A minus sign goes before the rupee sign, as in -₹50.00.
  return twoDecimals.format(amount).replace(/^(-?)/, '$1₹')
}

export function formatPercent(percent: number): string {
  return `${twoDecimals.format(percent)}%`
}
