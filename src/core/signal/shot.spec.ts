import { describe, expect, it } from 'vitest'

import { DEFAULT_CONTROLS } from '../controls'
import { Shot } from './shot'

import type { ControlKey, Controls, ModSlot } from '../controls'

const slot: ModSlot = {
  id: 0,
  source: 'trig',
  rateHz: 4,
  depth: 0.5,
  target: 'vSize',
  min: 0.01,
  max: 4,
}

const board: Controls = {
  ...DEFAULT_CONTROLS,
  bendUs: 24,
  bendShape: 0,
  crtBloom: 0.9,
}
const switchKeys = new Set<ControlKey>(['bendShape'])
const setup = { crtBloom: 0.3, bendShape: 2 }

const ring = (level: number) => {
  const shot = new Shot()
  shot.start({ slots: [slot], setup, level, switchKeys })
  const steps = []
  for (let step = shot.step(board); step !== null; step = shot.step(board)) {
    steps.push(step)
  }
  return steps
}

describe('a shot', () => {
  it('rests until it is started', () => {
    expect(new Shot().step(DEFAULT_CONTROLS)).toBeNull()
  })

  it('strikes its envelopes at the level it was played', () => {
    const shot = new Shot()
    shot.start({
      slots: [slot],
      setup: { phosphor: 0.9 },
      level: 0.5,
      switchKeys,
    })
    const step = shot.step(DEFAULT_CONTROLS)
    expect(step?.values[0]).toBeGreaterThan(0.45)
    expect(step?.values[0]).toBeLessThanOrEqual(0.5)
    expect(step?.setup.phosphor).toBeCloseTo(
      DEFAULT_CONTROLS.phosphor +
        (0.9 - DEFAULT_CONTROLS.phosphor) * (step?.depth ?? 0),
    )
  })

  it('ends once every envelope has settled', () => {
    const shot = new Shot()
    shot.start({ slots: [slot], setup: {}, level: 1, switchKeys })
    let frames = 0
    while (shot.step(DEFAULT_CONTROLS) !== null) frames++
    expect(frames).toBeGreaterThan(60)
    expect(frames).toBeLessThan(600)
    expect(shot.running).toBe(false)
  })

  it('starts over when it is hit again', () => {
    const shot = new Shot()
    shot.start({ slots: [slot], setup: {}, level: 1, switchKeys })
    for (let i = 0; i < 30; i++) shot.step(DEFAULT_CONTROLS)
    shot.start({ slots: [slot], setup: {}, level: 1, switchKeys })
    expect(shot.step(DEFAULT_CONTROLS)?.values[0]).toBeGreaterThan(0.9)
  })

  it('holds its setup less deeply when it is played softly', () => {
    const [soft] = ring(0.2)
    const [hard] = ring(1)
    expect(soft?.depth).toBeLessThan(hard?.depth ?? 0)
    expect(soft?.setup.crtBloom).toBeGreaterThan(hard?.setup.crtBloom ?? 1)
  })

  it('lets its hold decay to nothing by the last step', () => {
    expect(ring(1).at(-1)?.depth).toBe(0)
  })

  it('hands the board back where it was on its last ringing frame', () => {
    const last = ring(1)
      .filter(s => s.depth > 0)
      .at(-1)?.setup
    expect(last?.crtBloom).toBeCloseTo(board.crtBloom, 3)
    expect(last?.bendShape).toBeUndefined()
  })

  it('holds a mode while the ring is loud and releases it before it settles', () => {
    const steps = ring(1)
    expect(steps[0]?.setup.bendShape).toBe(2)
    const released = steps.findIndex(s => s.setup.bendShape === undefined)
    expect(released).toBeGreaterThan(0)
    expect(released).toBeLessThan(steps.length - 1)
  })

  it('leaves the board’s mode alone when it is played softly', () => {
    expect(ring(0.2).every(s => s.setup.bendShape === undefined)).toBe(true)
  })
})
