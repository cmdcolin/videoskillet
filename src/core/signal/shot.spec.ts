import { describe, expect, it } from 'vitest'

import { Shot } from './shot'

import type { ModSlot } from '../controls'

const slot: ModSlot = {
  id: 0,
  source: 'trig',
  rateHz: 4,
  depth: 0.5,
  target: 'vSize',
  min: 0.01,
  max: 4,
}

describe('a shot', () => {
  it('rests until it is started', () => {
    expect(new Shot().step()).toBeNull()
  })

  it('strikes its envelopes at the level it was played', () => {
    const shot = new Shot()
    shot.start({ slots: [slot], setup: { phosphor: 0.9 }, level: 0.5 })
    const step = shot.step()
    expect(step?.values[0]).toBeGreaterThan(0.45)
    expect(step?.values[0]).toBeLessThanOrEqual(0.5)
    expect(step?.setup).toEqual({ phosphor: 0.9 })
  })

  it('ends once every envelope has settled', () => {
    const shot = new Shot()
    shot.start({ slots: [slot], setup: {}, level: 1 })
    let frames = 0
    while (shot.step() !== null) frames++
    expect(frames).toBeGreaterThan(60)
    expect(frames).toBeLessThan(600)
    expect(shot.running).toBe(false)
  })

  it('starts over when it is hit again', () => {
    const shot = new Shot()
    shot.start({ slots: [slot], setup: {}, level: 1 })
    for (let i = 0; i < 30; i++) shot.step()
    shot.start({ slots: [slot], setup: {}, level: 1 })
    expect(shot.step()?.values[0]).toBeGreaterThan(0.9)
  })
})
