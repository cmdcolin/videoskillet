import { describe, expect, it } from 'vitest'

import { Capstan } from './capstan'
import { advanceCrossings } from './crossings'

const run = (speed: number, frames: number, capstan = new Capstan()) =>
  Array.from({ length: frames }, () => capstan.step(speed))

// The tape a frame moved, in tracks: the crossings it made, plus the one a
// standing tape makes.
const tape = (steps: { bars: number }[]) =>
  steps.reduce((sum, s) => sum + s.bars + 1, 0)

const turn = (phase: number) => phase - Math.floor(phase)

describe('Capstan', () => {
  it('turns steadily at play, pause and the search speeds', () => {
    for (const speed of [1, 0, 5, -3]) {
      const capstan = new Capstan()
      let phase = 0
      for (let i = 0; i < 20; i++) {
        phase = advanceCrossings(phase, speed - 1)
        expect(capstan.step(speed)).toEqual({
          bars: speed - 1,
          phase,
          stepped: false,
        })
      }
    }
  })

  it('moves the tape one frame of picture per pulse', () => {
    // A quarter of play speed is one pulse every eight frames, and a pulse is
    // two tracks, so eight frames move exactly a quarter of what play would.
    expect(tape(run(0.25, 8))).toBeCloseTo(2, 9)
    expect(tape(run(0.1, 20))).toBeCloseTo(2, 9)
    expect(tape(run(0.25, 80))).toBeCloseTo(20, 9)
  })

  it('stands the tape still between pulses', () => {
    const steps = run(0.1, 19)
    const standing = steps.filter(s => s.bars === -1)
    expect(standing.length).toBeGreaterThanOrEqual(15)
    expect(steps.filter(s => s.stepped)).toHaveLength(1)
  })

  it('pulses as often as the speed says', () => {
    // A window that ends part way through a wait, so no pulse sits on its edge.
    expect(run(0.25, 76).filter(s => s.stepped)).toHaveLength(10)
    expect(run(0.1, 190).filter(s => s.stepped)).toHaveLength(10)
  })

  it('parks the bar where it was after each pulse', () => {
    // Two whole tracks later the head crosses at the same place in its sweep,
    // so only the servo's slow hunt has moved the bar.
    const steps = run(0.25, 9)
    const before = turn(steps[0]!.phase + steps[0]!.bars + 1)
    const after = turn(steps[8]!.phase + steps[8]!.bars + 1)
    const moved = Math.abs(after - before)
    expect(Math.min(moved, 1 - moved)).toBeLessThan(0.05)
  })

  it('slides the bar off during a pulse', () => {
    // With the tape moving the head stays nearer its track, so a sweep makes
    // well under the one crossing a standing tape makes.
    const fastest = Math.max(...run(0.25, 8).map(s => s.bars))
    expect(fastest).toBeGreaterThan(-0.5)
    expect(fastest).toBeLessThanOrEqual(0)
  })

  it('runs backwards in review', () => {
    expect(tape(run(-0.25, 8))).toBeCloseTo(-2, 9)
    expect(Math.min(...run(-0.25, 8).map(s => s.bars))).toBeLessThan(-1.5)
  })

  it('joins play speed without a jump', () => {
    for (const s of run(0.999, 40)) expect(Math.abs(s.bars)).toBeLessThan(0.01)
  })

  it('starts a pulse on the frame slow motion begins', () => {
    const capstan = new Capstan()
    run(1, 10, capstan)
    expect(capstan.step(0.1).stepped).toBe(true)
    run(1, 3, capstan)
    expect(capstan.step(0.1).stepped).toBe(true)
  })

  it('slides the bar by as much of the sweep as the tracking control turns', () => {
    const still = new Capstan()
    const turned = new Capstan()
    const a = still.step(0)
    const b = turned.step(0, 0.25)
    expect(turn(a.phase - b.phase)).toBeCloseTo(0.25, 9)
    // A control left alone moves nothing.
    expect(turned.step(0).phase - b.phase).toBeCloseTo(
      still.step(0).phase - a.phase,
      12,
    )
  })

  it('keeps the pattern inside the wrap however long it runs', () => {
    const steps = run(0.5, 5000)
    for (const s of steps) expect(Math.abs(s.phase)).toBeLessThan(1024)
  })
})
