// Turns the game's days and quarters into dates.
//
// Day 0 is 30 June 2023, the end of the first quarter. Each quarter has 62 trading days.
// Real ones have a few more or less, so ours are spread evenly over its weekdays.

export const DAYS_PER_QUARTER = 62
export const DAYS_PER_YEAR = DAYS_PER_QUARTER * 4

const DAY = 24 * 60 * 60 * 1000

// The last date of a quarter. Quarter 0 is April to June 2023.
const quarterEnd = (index: number) => Date.UTC(2023, 6 + index * 3, 0)

export function dateOfDay(day: number): Date {
  // The last day of each quarter belongs to that quarter, not the next one.
  const quarter = Math.ceil(day / DAYS_PER_QUARTER)
  const dayOfQuarter = day - (quarter - 1) * DAYS_PER_QUARTER

  const weekdays: number[] = []
  for (let time = quarterEnd(quarter - 1) + DAY; time <= quarterEnd(quarter); time += DAY) {
    const weekday = new Date(time).getUTCDay()
    if (weekday !== 0 && weekday !== 6) weekdays.push(time)
  }
  const position = Math.ceil((dayOfQuarter / DAYS_PER_QUARTER) * weekdays.length) - 1
  return new Date(weekdays[position])
}
