import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { asEngine, fakeEngine } from './fakeEngine'
import { runSound } from './soundCode'

let stop = () => {}
const clock = { currentTime: 0 }
const bench = (code: string) => {
  const engine = fakeEngine()
  let frame = () => {}
  const { audioState } = engine
  audioState.context.mockReturnValue({
    get currentTime() {
      return clock.currentTime
    },
    createGain: () => ({}),
  })
  audioState.onFrame = cue => {
    frame = cue
    return () => {
      frame = () => {}
    }
  }
  audioState.nodeTime = () => clock.currentTime
  const failed = vi.fn<(message: string) => void>()
  stop = runSound(asEngine(engine), code, failed)
  // Runs the clock on by `seconds`, drawing a frame every hundredth.
  const go = (seconds: number) => {
    for (let i = 0; i < seconds * 100; i++) {
      clock.currentTime += 0.01
      vi.advanceTimersByTime(10)
      frame()
    }
  }
  return { engine, failed, go }
}

beforeEach(() => {
  vi.useFakeTimers()
  clock.currentTime = 0
})
afterEach(() => {
  stop()
  vi.useRealTimers()
})

test('strikes the picture as each hit is heard, and not as it is planned', () => {
  const { engine, go } = bench('every(1, (step, time) => tv.hit(time))')
  go(0.04)
  expect(engine.audioState.strike).not.toHaveBeenCalled()
  go(2.5)
  expect(engine.audioState.strike).toHaveBeenCalledTimes(3)
})

test('moves a setting from one value to another', () => {
  const { engine } = bench(`
    tv.move('looseUnevenUs', 'hit', 2, 28)
    tv.move('looseAt', 'note', 0.2, 0.7)
    tv.move('loosePull', 'hit', 40, 10)
  `)
  expect(engine.getControls()).toMatchObject({
    looseUnevenUs: 2,
    loosePull: 40,
  })
  expect(engine.getControls().looseAt).toBeCloseTo(0.45)
  expect(engine.getModSlots()).toMatchObject([
    { target: 'looseUnevenUs', depth: 1, min: 2, max: 28 },
    { target: 'looseAt', depth: 0.5, min: 0.2, max: 0.7 },
    { target: 'loosePull', depth: -1, min: 10, max: 40 },
  ])
})

test.each([
  ['tv.set({ loosePul: 3 })', 'no setting "loosePul"'],
  ["tv.move('looseAt', 'kick', 0, 1)", 'Nothing called "kick"'],
  ['every(0, () => {})', 'at least'],
  ['const = 3', ''],
])('says what is wrong with %s and changes nothing', (code, says) => {
  expect(() => bench(code)).toThrow(says)
})

test('a step that fails stops the sound and says why', () => {
  const { engine, failed, go } = bench(
    'every(0.1, (step, time) => { tv.hit(time); if (step === 2) oops() })',
  )
  go(1)
  expect(failed).toHaveBeenCalledTimes(1)
  expect(failed.mock.calls[0]![0]).toContain('oops')
  engine.audioState.strike.mockClear()
  go(1)
  expect(engine.audioState.strike).not.toHaveBeenCalled()
})

test('a tab that slept picks up from now', () => {
  const { engine, go } = bench('every(0.1, (step, time) => tv.hit(time))')
  go(0.2)
  clock.currentTime += 60
  engine.audioState.strike.mockClear()
  go(0.5)
  expect(engine.audioState.strike.mock.calls.length).toBeLessThan(9)
})
