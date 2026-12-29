// Three to six round prices to draw lines at, such as 600, 700 and 800.
export function gridLines(low: number, high: number): number[] {
  const rough = (high - low) / 4
  const size = 10 ** Math.floor(Math.log10(rough))
  const step = size * [1, 2, 5, 10].find((times) => size * times >= rough)!
  const lines: number[] = []
  for (let price = Math.ceil(low / step) * step; price <= high; price += step) lines.push(price)
  return lines
}
