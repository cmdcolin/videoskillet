import { describe, expect, test } from 'vitest'

import { formatAt, samplesIn, writeSound } from './soundPicture'
import { createTrace, greysOf, pathOf, SCOPE } from './soundTrace'

const FORMAT = formatAt(48_000)
const { wide, high, line, sync, porch } = FORMAT
const FRAME = samplesIn(FORMAT)

// A picture that goes from black on the left to white on the right.
const ramp = () => {
  const rgba = new Uint8ClampedArray(wide * high * 4)
  for (let i = 0; i < wide * high; i++) {
    const grey = (255 * (i % wide)) / (wide - 1)
    rgba.set([grey, grey, grey, 255], i * 4)
  }
  return rgba
}

const soundOf = (frames: number) => {
  const l = new Float32Array(FRAME)
  writeSound(FORMAT, ramp(), l, new Float32Array(FRAME))
  const all = new Float32Array(FRAME * frames)
  for (let f = 0; f < frames; f++) all.set(l, f * FRAME)
  return all
}

// The waves a trace gives for `sound`, fed as bender hands it over.
const wavesOf = (sound: Float32Array) => {
  const take = createTrace(FORMAT)
  const waves: Float32Array[] = []
  for (let at = 0; at < sound.length; at += 1024) {
    const wave = take(sound.subarray(at, at + 1024))
    if (wave !== null) waves.push(wave.slice())
  }
  return waves
}

describe('the lines a scope shows', () => {
  test('are the same two each time a frame comes round', () => {
    const waves = wavesOf(soundOf(4))
    expect(waves).toHaveLength(4)
    for (const wave of waves) {
      expect(wave).toHaveLength(2 * line)
      expect(wave).toEqual(waves[0])
    }
  })

  test('start on a sync dip and rise from black to white', () => {
    const [wave] = wavesOf(soundOf(1))
    for (const start of [0, line]) {
      expect(wave![start]).toBeCloseTo(-0.5)
      expect(wave![start + sync]).toBeCloseTo(-0.3)
      expect(wave![start + sync + porch]).toBeCloseTo(-0.3)
      expect(wave![start + line - 1]).toBeCloseTo(0.5)
    }
  })

  test('are lines of the picture from wherever the sound is joined', () => {
    for (let at = 0; at < FRAME; at += 5 * line + 7)
      for (const wave of wavesOf(soundOf(3).subarray(at))) {
        expect(wave[0], `from ${at}`).toBeCloseTo(-0.5)
        expect(Math.max(...wave), `from ${at}`).toBeCloseTo(0.5)
      }
  })
})

describe('drawing a wave', () => {
  test('puts loud at the top of the box and quiet at the foot', () => {
    expect(pathOf(Float32Array.of(-2, 0, 2))).toBe(
      `M0.0 ${SCOPE.high.toFixed(1)}L${(SCOPE.wide / 2).toFixed(1)} ${(SCOPE.high / 2).toFixed(1)}L${SCOPE.wide.toFixed(1)} 0.0`,
    )
  })

  test('has the greys the set draws from the same samples', () => {
    expect([...greysOf(Float32Array.of(-0.5, -0.3, 0.5, 0.9))]).toEqual([
      0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255,
    ])
  })
})
