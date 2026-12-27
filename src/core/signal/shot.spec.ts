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
const unbent: Controls = { ...board, bendUs: 0 }
const switchKeys = new Set<ControlKey>(['bendShape'])
const inert = (key: ControlKey, c: Controls) =>
  key === 'bendShape' && c.bendUs === 0
const setup = { crtBloom: 0.3, bendShape: 2 }

const ring = (level: number, on: Controls = board) => {
  const shot = new Shot()
  shot.start({ slots: [slot], setup, level, switchKeys, inert })
  const steps = []
  for (let step = shot.step(on); step !== null; step = shot.step(on)) {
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
      inert,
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
    shot.start({ slots: [slot], setup: {}, level: 1, switchKeys, inert })
    let frames = 0
    while (shot.step(DEFAULT_CONTROLS) !== null) frames++
    expect(frames).toBeGreaterThan(60)
    expect(frames).toBeLessThan(600)
    expect(shot.running).toBe(false)
  })

  it('starts over when it is hit again', () => {
    const shot = new Shot()
    shot.start({ slots: [slot], setup: {}, level: 1, switchKeys, inert })
    for (let i = 0; i < 30; i++) shot.step(DEFAULT_CONTROLS)
    shot.start({ slots: [slot], setup: {}, level: 1, switchKeys, inert })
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

  it.each([1, 0.2])(
    'takes over a mode the board leaves unused for the whole ring at level %s',
    level => {
      const steps = ring(level, unbent)
      expect(steps[0]?.setup.bendShape).toBe(2)
      expect(steps.at(-1)?.setup.bendShape).toBe(2)
    },
  )

  it.each([1, 0.2])(
    'leaves a mode the board is using alone at level %s',
    level => {
      expect(ring(level).every(s => s.setup.bendShape === undefined)).toBe(true)
    },
  )

  it('leaves a ringing shot alone where the new one yields, and takes over from another that yields', () => {
    const shot = new Shot()
    const plan = { slots: [slot], setup: {}, level: 1, switchKeys, inert }
    const nudge = { ...plan, slots: [{ ...slot, id: 9 }], yields: true }
    const playing = () => shot.step(board)?.slots[0]?.id
    shot.start(plan)
    shot.start(nudge)
    expect(playing()).toBe(0)
    while (shot.running) shot.step(board)
    shot.start(nudge)
    shot.start({ ...nudge, slots: [{ ...slot, id: 10 }] })
    expect(playing()).toBe(10)
    shot.start(plan)
    expect(playing()).toBe(0)
  })
})
