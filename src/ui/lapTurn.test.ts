import { describe, expect, it } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { SAMPLE_RATE } from '../core/signal/constants'
import { delayForTurn, lapTurn } from './lapTurn'

const at = (over: Partial<typeof DEFAULT_CONTROLS>) =>
  lapTurn({ ...DEFAULT_CONTROLS, ...over })
const sampleUs = 1e6 / SAMPLE_RATE

describe('hue turn per lap of the mixer loop', () => {
  it('comes back half a cycle out with no delay, from the frame alone', () => {
    const t = at({ cfbDelayUs: 0 })
    expect(Math.abs(t.from)).toBeCloseTo(180, 6)
    expect(t.to).toBe(t.from)
  })

  it('turns the stock loop about 13° clockwise', () => {
    expect(at({}).from).toBeCloseTo(-13.3, 1)
  })

  it('turns a quarter cycle clockwise per sample of delay', () => {
    const a = at({ cfbDelayUs: 2 * sampleUs }).from
    const b = at({ cfbDelayUs: 2.5 * sampleUs }).from
    expect(a).toBeCloseTo(0, 6)
    expect(b).toBeCloseTo(-45, 6)
  })

  it('adds half a cycle per line of offset', () => {
    const t = at({ cfbDelayUs: 2 * sampleUs, cfbLines: 1 })
    expect(Math.abs(t.from)).toBeCloseTo(180, 6)
  })

  it('drops the frame half cycle when the return is colour framed', () => {
    expect(at({ cfbDelayUs: 0, cfbFraming: 1 }).from).toBeCloseTo(0, 6)
    const framed = at({ cfbDelayUs: 2 * sampleUs, cfbFraming: 1 })
    expect(Math.abs(framed.from)).toBeCloseTo(180, 6)
  })

  it('fans along the line with the read clock off', () => {
    const t = at({ cfbDelayUs: 2 * sampleUs, cfbClockPct: 0.1 })
    expect(t.from - t.to).toBeCloseTo(754 * 0.001 * 90, 6)
  })

  it('fans with the level when the varactor pulls', () => {
    const servoUs = sampleUs
    const t = at({ cfbDelayUs: 2 * sampleUs, cfbServoUs: servoUs })
    expect(t.from - t.to).toBeCloseTo(0.925 * 90, 6)
  })
})

describe('the delay that turns one lap to an angle', () => {
  it('lands the turn on the angle asked for', () => {
    for (const deg of [-170, -90, -13, 0, 45, 120]) {
      const cfbDelayUs = delayForTurn(DEFAULT_CONTROLS, deg)
      expect(at({ cfbDelayUs }).from).toBeCloseTo(deg, 6)
    }
  })

  it('goes the shortest way round from the current delay', () => {
    const now = DEFAULT_CONTROLS.cfbDelayUs
    const next = delayForTurn(DEFAULT_CONTROLS, at({}).from - 30)
    expect(next - now).toBeCloseTo((30 / 90) * sampleUs, 6)
  })

  it('takes a full cycle later rather than a delay below zero', () => {
    const cfbDelayUs = delayForTurn({ ...DEFAULT_CONTROLS, cfbDelayUs: 0 }, 90)
    expect(cfbDelayUs).toBeGreaterThan(0)
    expect(at({ cfbDelayUs }).from).toBeCloseTo(90, 6)
  })

  it('lands the turn on the angle asked for with the return framed', () => {
    const c = { ...DEFAULT_CONTROLS, cfbFraming: 1 }
    for (const deg of [-90, 0, 60]) {
      const cfbDelayUs = delayForTurn(c, deg)
      expect(at({ cfbFraming: 1, cfbDelayUs }).from).toBeCloseTo(deg, 6)
    }
  })

  it('aims the middle of a fanned turn', () => {
    const c = { ...DEFAULT_CONTROLS, cfbClockPct: 0.05 }
    const t = lapTurn({ ...c, cfbDelayUs: delayForTurn(c, 60) })
    expect((t.from + t.to) / 2).toBeCloseTo(60, 6)
  })
})
