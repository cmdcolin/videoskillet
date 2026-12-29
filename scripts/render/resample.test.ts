import { expect, it } from 'vitest'

import { resample } from './audio.ts'

it('keeps the length in seconds and the pitch at 59.94 fps', () => {
  const from = (525 * 60000) / 1001
  const tone = Float32Array.from({ length: Math.round(from) }, (_, i) =>
    Math.sin((2 * Math.PI * 100 * i) / from),
  )
  const out = resample(tone, from, 48000)
  expect(Math.abs(out.length - 48000)).toBeLessThan(3)
  let rises = 0
  for (let i = 1; i < out.length; i++)
    if (out[i - 1]! < 0 && out[i]! >= 0) rises++
  expect(Math.abs(rises - 100)).toBeLessThanOrEqual(1)
})

it('gives nothing for nothing', () => {
  expect(resample(new Float32Array(0), 31500, 48000)).toHaveLength(0)
})
