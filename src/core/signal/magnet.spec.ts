import { describe, expect, test } from 'vitest'

import { MASK_H, MASK_W, MaskField, magnetField } from './magnet'

const AWAY = {
  field: 0,
  x: 0.5,
  y: 0.5,
  reach: 0.28,
  side: 0,
  hold: 0.7,
  degauss: 0,
}
const HELD = { ...AWAY, field: 1 }

const strongest = (mask: MaskField) => {
  let best = 0
  for (const v of mask.cells) best = Math.max(best, Math.abs(v))
  return best
}

const run = (mask: MaskField, m: typeof AWAY, frames: number) => {
  for (let i = 0; i < frames; i++) mask.step(m)
}

describe('the field of a magnet on the glass', () => {
  test('a pole pushes the beams round itself and not at its centre', () => {
    expect(magnetField(HELD, 0.5, 0.5).map(Math.abs)).toEqual([0, 0])
    const [rx, ry] = magnetField(HELD, 0.6, 0.5)
    const [lx, ly] = magnetField(HELD, 0.4, 0.5)
    expect(rx).toBeCloseTo(0)
    expect(lx).toBeCloseTo(0)
    expect(ry).toBeGreaterThan(0.5)
    expect(ly).toBeCloseTo(-ry)
  })

  test('a magnet laid flat pushes hardest under itself', () => {
    const flat = { ...HELD, side: 1 }
    const [, centre] = magnetField(flat, 0.5, 0.5)
    const [, out] = magnetField(flat, 0.7, 0.5)
    expect(centre).toBeCloseTo(1)
    expect(Math.abs(out)).toBeLessThan(centre)
  })

  // The push is the field turned a quarter turn, and a magnet's field has no
  // curl, so the push has no divergence. One that ran along the field would.
  test.each([0, 0.4, 1])('pushes across the field, laid %d flat', side => {
    const m = { ...HELD, side }
    const e = 1e-4
    for (const [u, v] of [
      [0.55, 0.7],
      [0.35, 0.4],
      [0.5, 0.8],
    ] as const) {
      const across =
        magnetField(m, u + (e * 3) / 4, v)[0] -
        magnetField(m, u - (e * 3) / 4, v)[0]
      const down = magnetField(m, u, v + e)[1] - magnetField(m, u, v - e)[1]
      expect((across + down) / (2 * e)).toBeCloseTo(0, 3)
    }
  })
})

describe('the shadow mask', () => {
  test('holds nothing until a magnet has been near it', () => {
    const mask = new MaskField()
    expect(mask.step(AWAY)).toBe(false)
    expect(mask.on).toBe(false)
  })

  test('keeps its share of the field after the magnet has gone', () => {
    const mask = new MaskField()
    run(mask, HELD, 40)
    run(mask, AWAY, 200)
    expect(mask.on).toBe(true)
    expect(strongest(mask)).toBeCloseTo(0.7, 1)
  })

  test('a weaker pass leaves a stronger stain as it was', () => {
    const mask = new MaskField()
    run(mask, HELD, 40)
    const before = strongest(mask)
    run(mask, { ...HELD, field: -0.3 }, 40)
    expect(strongest(mask)).toBeCloseTo(before)
  })

  test('holding the magnet elsewhere does not rub out an old stain', () => {
    const mask = new MaskField()
    run(mask, { ...HELD, x: 0.15 }, 40)
    const old = (Math.round(0.5 * (MASK_H - 1)) * MASK_W + 5) * 2 + 1
    const before = mask.cells[old]!
    expect(Math.abs(before)).toBeGreaterThan(0.3)
    run(mask, { ...HELD, x: 0.9, reach: 0.1 }, 600)
    expect(mask.cells[old]).toBeCloseTo(before)
  })

  test('stops writing once a held magnet has settled, until it moves', () => {
    const mask = new MaskField()
    run(mask, HELD, 60)
    expect(mask.step(HELD)).toBe(false)
    expect(mask.on).toBe(true)
    expect(mask.step({ ...HELD, x: 0.6 })).toBe(true)
  })

  test('takes nothing when the share it keeps is zero', () => {
    const mask = new MaskField()
    run(mask, { ...HELD, hold: 0 }, 40)
    expect(mask.on).toBe(false)
  })

  test('lets go of its stain once the magnet is off and its share is zero', () => {
    const mask = new MaskField()
    run(mask, HELD, 40)
    expect(mask.step({ ...AWAY, hold: 0 })).toBe(true)
    expect(mask.on).toBe(false)
    expect(strongest(mask)).toBe(0)
    expect(mask.step({ ...AWAY, hold: 0 })).toBe(false)
  })

  test('one press of the lab’s Degauss wipes it clean', () => {
    const mask = new MaskField()
    run(mask, { ...HELD, hold: 1, field: 1.5 }, 60)
    const frames = 60
    for (let i = 0; i <= frames; i++) {
      const degauss = 1 - Math.abs((2 * i) / frames - 1)
      mask.step({ ...AWAY, degauss })
    }
    expect(mask.on).toBe(false)
  })

  test('the coil wipes it clean', () => {
    const mask = new MaskField()
    run(mask, HELD, 40)
    run(mask, { ...AWAY, degauss: 1 }, 90)
    expect(mask.on).toBe(false)
    expect(mask.cells).toEqual(new Float32Array(MASK_W * MASK_H * 2))
  })
})
