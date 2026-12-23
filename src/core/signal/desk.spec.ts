import { expect, test } from 'vitest'

import { SAMPLE_RATE, SAMPLES_PER_LINE, SYNC_LEN } from './constants'
import { DESK_STEP, deskValues, howlEdge } from './desk'

const STOCK = {
  quality: 0.3,
  gain: 1,
  howl: 0,
  audioV: 0,
  leakPct: 11,
  send: 0,
  echoLines: 16,
  fader: 1,
  pedalFlip: false,
  pedalKHz: 90,
  pedalSpeed: 1,
  pedalChunk: 120,
}

// The linear part of desk.wgsl's loop: three poles and the feedback patch.
const run = (
  k: ReturnType<typeof deskValues>,
  steps: number,
  input: (i: number) => number,
) => {
  let pre = 0
  let bus = 0
  let out = 0
  const trace: number[] = []
  for (let i = 0; i < steps; i++) {
    const drive = input(i) + (k.deskFb * out) / k.deskGain
    pre += (k.deskGain * drive - pre) * k.deskPre
    bus += (pre - bus) * k.deskBus
    out += (bus - out) * k.deskBus
    trace.push(out)
  }
  return trace
}

const peak = (xs: number[]) => Math.max(...xs.map(Math.abs))

test('a UB802 loses 3 dB at 160 kHz', () => {
  const k = deskValues({ ...STOCK, quality: 0.39 })
  const w = (2 * Math.PI * 160e3 * DESK_STEP) / SAMPLE_RATE
  const out = run(k, 6000, i => Math.sin(w * i)).slice(3000)
  expect(peak(out)).toBeGreaterThan(0.66)
  expect(peak(out)).toBeLessThan(0.76)
})

test('gain costs bandwidth', () => {
  const at = (gain: number) => deskValues({ ...STOCK, gain }).deskPre
  expect(at(5)).toBeLessThan(at(1))
  expect(at(50)).toBeLessThan(at(5) / 3)
})

test.each([
  [0.1, 1],
  [0.42, 5],
  [0.9, 20],
])(
  'feedback 1 is the edge of howling at quality %d, gain %d',
  (quality, gain) => {
    const tail = (howl: number) => {
      const out = run(deskValues({ ...STOCK, quality, gain, howl }), 8000, i =>
        i === 0 ? 1 : 0,
      )
      return peak(out.slice(-1000)) / peak(out.slice(1000, 2000))
    }
    expect(tail(0.95)).toBeLessThan(0.5)
    expect(tail(1.05)).toBeGreaterThan(2)
  },
)

test('three equal poles howl at about eight times', () => {
  expect(howlEdge(0.01, 0.01)).toBeGreaterThan(7)
  expect(howlEdge(0.01, 0.01)).toBeLessThan(8.3)
})

test('a row runs up for longer over a dead band or a ringing loop', () => {
  const warm = (k: Partial<typeof STOCK>) =>
    deskValues({ ...STOCK, quality: 0.6, ...k }).deskWarm
  expect(warm({})).toBeLessThan(SAMPLES_PER_LINE)
  expect(warm({ quality: 0.1 })).toBeGreaterThanOrEqual(SAMPLES_PER_LINE)
  expect(warm({ howl: 1 })).toBeGreaterThan(warm({}))
  expect(warm({ howl: 1.2, gain: 50, quality: 0 })).toBeLessThanOrEqual(
    SAMPLES_PER_LINE * 2,
  )
  expect(warm({ howl: 0.42 }) % DESK_STEP).toBe(0)
})

test('a pedal playing two lines backwards mirrors the line and keeps its sync', () => {
  const k = deskValues({
    ...STOCK,
    send: 0.8,
    echoLines: -0.07,
    pedalSpeed: -1,
    pedalChunk: 2,
  })
  // Where desk.wgsl's first read point is on the line, `n` samples in.
  const readAt = (n: number) => {
    const turns = (n * (1 - k.deskSpeed)) / k.deskChunk
    const slide = turns - Math.floor(turns)
    const at = n - k.deskEcho - slide * k.deskChunk
    return at - Math.floor(at / SAMPLES_PER_LINE) * SAMPLES_PER_LINE
  }
  expect(readAt(300) - readAt(301)).toBeCloseTo(1, 6)
  for (const s of [0, 20, 40, 60]) expect(readAt(s)).toBeLessThan(SYNC_LEN)
})
