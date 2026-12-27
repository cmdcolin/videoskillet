import { expect, test } from 'vitest'

import { keepLap, NO_LAPS } from './laps'

const lapsAfter = (n: number) => {
  let laps = NO_LAPS
  for (let i = 0; i < n; i++) laps = keepLap(laps, {} as ImageData)
  return laps
}
const numbers = (n: number) => lapsAfter(n).kept.map(({ lap }) => lap)

test('keeps every lap while there is room', () => {
  expect(numbers(5)).toEqual([1, 2, 3, 4, 5])
})

test('thins out evenly on a long run, back to the first lap', () => {
  for (const n of [25, 60, 400]) {
    const kept = numbers(n)
    expect(lapsAfter(n).count).toBe(n)
    expect(kept[0]).toBe(1)
    expect(kept.length).toBeGreaterThanOrEqual(12)
    expect(kept.length).toBeLessThanOrEqual(24)
    const gaps = new Set(kept.slice(1).map((lap, i) => lap - kept[i]!))
    expect(gaps.size).toBe(1)
    expect(n - kept.at(-1)!).toBeLessThan([...gaps][0]!)
  }
})
