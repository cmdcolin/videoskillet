import { expect, test } from 'vitest'

import {
  DISH_MID,
  DISH_PRE_HI,
  DISH_PRE_LO,
  DISH_PRE_POLE,
  DISH_SWING,
  dishValues,
} from './dish'

const STOCK = { offMHz: 0, devMHz: 6, widthMHz: 7.2, snow: 0.22 }
const PRE_C = DISH_PRE_HI - DISH_PRE_LO

// A repeatable stand-in for the shader's noise.
const normals = () => {
  let s = 1
  const uniform = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return (s + 1) / 4294967297
  }
  return () =>
    Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform())
}

const section = (g: number, turn: number, d: number) => {
  let s1 = 0
  let s2 = 0
  return (x: number) => {
    const y = g * x + s1
    s1 = 2 * g * x - turn * y + s2
    s2 = g * x - d * y
    return y
  }
}

// dish.wgsl's walk down one line, two steps a sample, over a list of levels.
const receive = (levels: number[], knobs = STOCK) => {
  const { dishOff, dishDev, dishCorner: k, dishSnow } = dishValues(knobs)
  const filter = () => {
    const [a, b] = [1.8478, 0.7654].map(damp => {
      const n = 1 / (1 + damp * k + k * k)
      return section(k * k * n, 2 * (k * k - 1) * n, (1 - damp * k + k * k) * n)
    })
    return (x: number) => b!(a!(x))
  }
  const [re, im] = [filter(), filter()]
  const noise = normals()
  let pre = (levels[0]! - DISH_MID) / DISH_SWING
  let post = pre
  let phase = 0
  let [lastRe, lastIm] = [1, 0]
  return levels.map(level => {
    const v = (level - DISH_MID) / DISH_SWING
    let sum = 0
    for (let half = 0; half < 2; half++) {
      pre += DISH_PRE_POLE * (v - pre)
      phase += dishDev * (DISH_PRE_HI * v - PRE_C * pre) + dishOff
      const x = re(Math.cos(2 * Math.PI * phase) + dishSnow * noise())
      const y = im(Math.sin(2 * Math.PI * phase) + dishSnow * noise())
      const step =
        Math.atan2(y * lastRe - x * lastIm, x * lastRe + y * lastIm) /
        (2 * Math.PI)
      ;[lastRe, lastIm] = [x, y]
      const heard = (step - dishOff) / dishDev
      const flat =
        (heard + PRE_C * (1 - DISH_PRE_POLE) * post) /
        (DISH_PRE_HI - PRE_C * DISH_PRE_POLE)
      post += DISH_PRE_POLE * (flat - post)
      sum += 0.5 * flat
    }
    return DISH_MID + DISH_SWING * sum
  })
}

const flat = (ire: number) => Array.from({ length: 900 }, () => ire)
// The rms error over a flat field, once the filters have settled.
const error = (ire: number, knobs: typeof STOCK) => {
  const out = receive(flat(ire), knobs).slice(100)
  return Math.sqrt(out.reduce((a, v) => a + (v - ire) ** 2, 0) / out.length)
}

test.each([-40, 0, 50, 100])('a tuned receiver hands back %d IRE', ire => {
  const out = receive(flat(ire), { ...STOCK, snow: 0 }).slice(100)
  for (const v of out) expect(v).toBeCloseTo(ire, 1)
})

test('tuned high, whites break up and shadows and sync hold', () => {
  const knobs = { ...STOCK, offMHz: 3.5 }
  expect(error(100, knobs)).toBeGreaterThan(40)
  expect(error(10, knobs)).toBeLessThan(10)
  expect(error(-40, knobs)).toBeLessThan(10)
})

test('tuned low, sync breaks up and whites hold', () => {
  const knobs = { ...STOCK, offMHz: -3.5 }
  expect(error(-40, knobs)).toBeGreaterThan(40)
  expect(error(100, knobs)).toBeLessThan(10)
})

test('noise in tune hardly shows until it is as strong as the carrier', () => {
  expect(error(50, STOCK)).toBeLessThan(5)
  expect(error(50, { ...STOCK, snow: 2 })).toBeGreaterThan(25)
})
