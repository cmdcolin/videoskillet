import { describe, expect, it } from 'vitest'

import { rngFor } from '../core/rng'
import { CELLS_X, CELLS_Y, cellsOf, readPicture } from './picture'

import type { Sample } from './picture'

const N = CELLS_X * CELLS_Y * 3
const field = (r: number, g = r, b = r) =>
  Float32Array.from({ length: N }, (_, i) => [r, g, b][i % 3]!)

// Six seconds at 60 frames, a kick every half second that lets go over a fifth
// of a second as the engine's does. `shift` is how far each frame moves.
const take = (shift: (sinceKick: number, i: number) => number): Sample[] => {
  const samples: Sample[] = []
  let hit = 0
  for (let i = 0; i < 360; i++) {
    const since = i % 30
    hit = since === 0 ? 1 : hit * 0.82
    const by = shift(since, i)
    samples.push({
      at: (i * 1000) / 60,
      hit,
      cells: Float32Array.from(
        { length: N },
        (_, c) => 0.4 + 0.3 * Math.sin(c / 20 + by),
      ),
    })
  }
  return samples
}

describe('reading a picture', () => {
  it('names black, grey and still', () => {
    const frames = (cells: Float32Array) =>
      [0, 16, 32].map(at => ({ at, hit: 0, cells }))
    expect(readPicture(frames(field(0))).says).toContain('black')
    const grey = readPicture(frames(field(0.5)))
    expect(grey.says).toBe('The picture is a flat field.')
    expect(grey.beat).toBeNull()
    const stripes = Float32Array.from({ length: N }, (_, i) =>
      Math.floor(i / 30) % 2 === 0 ? 0.2 : 0.7,
    )
    expect(readPicture(frames(stripes)).says).toBe(
      'The picture is still and grey. No kick was heard.',
    )
    expect(readPicture(frames(field(0.6, 0.2, 0.2))).says).not.toContain('grey')
  })

  it('says when no frames came', () => {
    expect(readPicture([]).says).toContain('No new frames')
  })

  it('hears a picture that jumps on the kick', () => {
    const { beat, says } = readPicture(take(since => Math.exp(-since / 5)))
    expect(beat?.landed).toBe(beat?.hits)
    expect(says).toContain('jumps on the beat')
  })

  it('does not credit a picture that ignores the kick', () => {
    const drift = readPicture(take((_, i) => i / 20))
    expect(drift.beat?.landed).toBe(0)
    const rand = rngFor(4)
    const jitter = readPicture(take(() => rand()))
    expect(jitter.beat!.landed / jitter.beat!.hits).toBeLessThan(0.5)
    expect(jitter.says).toContain('does not follow')
  })

  it('declines to judge a beat from a few frames', () => {
    const sparse = take(since => Math.exp(-since / 5)).filter(
      (_, i) => i % 15 === 0,
    )
    const reading = readPicture(sparse)
    expect(reading.beat).toBeNull()
    expect(reading.says).toContain('too few to judge')
  })

  it('averages a frame into cells', () => {
    const rgba = new Uint8Array(64 * 40 * 4).fill(255)
    expect(Math.min(...cellsOf(rgba, 64, 40))).toBeCloseTo(1)
  })
})
