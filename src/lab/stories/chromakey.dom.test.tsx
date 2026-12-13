import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { ChromakeyPanel } from './chromakey'

vi.mock('../broadcast', () => ({
  SUFFIX: '.h264.mp4',
  useBackdrop: () => {},
  useForeground: () => document.createElement('video'),
}))

afterEach(cleanup)

const opened = () => {
  const engine = fakeEngine()
  render(<ChromakeyPanel {...storyProps(engine)} />)
  return engine
}

const pickIn = (row: string, name: string) =>
  fireEvent.click(
    within(screen.getByRole('radiogroup', { name: row })).getByRole('radio', {
      name,
    }),
  )

describe('the chroma key story', () => {
  test('opens on ghosts: the store as the fill, a long odd hold and a border', () => {
    const engine = opened()
    const { scramble, bKeyFill, cfbHold, bKeyEdge, cfbMix } =
      engine.getControls()
    expect([scramble, bKeyFill, bKeyEdge, cfbMix]).toEqual([0, 2, 1, 0])
    expect(cfbHold).toBeGreaterThan(20)
    expect((cfbHold + 1) % 2).toBe(0)
  })

  test('the colour loop brings its wobble and takes the ghosts away', () => {
    const engine = opened()
    pickIn('Mixer', 'colour loop')
    expect(engine.getControls().cfbReturn).toBe(1)
    expect(engine.getControls().bKeyFill).toBe(0)
    expect(engine.getModSlots().length).toBeGreaterThan(0)
  })

  test('a clean mixer leaves no loop, no wobble and deck B locked', () => {
    const engine = opened()
    pickIn('Mixer', 'ring mod loop')
    pickIn('Mixer', 'clean')
    const { cfbMix, cfbRing, bGain } = engine.getControls()
    expect([cfbMix, cfbRing, bGain]).toEqual([0, 0, 1])
    expect(engine.getModSlots()).toEqual([])
  })

  test('slipping genlock fills the hole from the store and retakes the backdrop', () => {
    const engine = opened()
    engine.retakeFreeze.mockClear()
    pickIn('Mixer', 'slipping genlock')
    const { bKeyFill, cfbHold, bGenlock } = engine.getControls()
    expect([bKeyFill, bGenlock]).toEqual([2, 1])
    expect((cfbHold + 1) % 2).toBe(0)
    expect(engine.retakeFreeze).toHaveBeenCalled()
  })

  test('every mixer patch keeps the keyer cutting', () => {
    const engine = opened()
    for (const name of [
      'clean',
      'colour loop',
      'ring mod loop',
      'slipping genlock',
    ]) {
      pickIn('Mixer', name)
      expect(engine.getControls().bKey, name).toBe(1)
    }
  })

  test('stamps the live picture into a frozen fill and freezes again', () => {
    vi.useFakeTimers()
    const engine = opened()
    expect(screen.queryByRole('button', { name: 'Stamp him in' })).toBeNull()
    pickIn('Fill', 'freeze')
    fireEvent.click(screen.getByRole('button', { name: 'Stamp him in' }))
    expect(engine.getControls().bKeyFill).toBe(2)
    act(() => {
      vi.advanceTimersByTime(100)
    })
    expect(engine.getControls().bKeyFill).toBe(3)
    vi.useRealTimers()
  })

  test('picking ghosts under a loop patch takes the loop and its wobble out', () => {
    const engine = opened()
    pickIn('Mixer', 'colour loop')
    pickIn('Fill', 'ghosts')
    const { cfbMix, cfbGain, cfbReturn, bKeyFill } = engine.getControls()
    expect([cfbMix, cfbGain, cfbReturn, bKeyFill]).toEqual([0, 1, 0, 2])
    expect(engine.getModSlots()).toEqual([])
  })

  test('a change of keyer mode retakes the backdrop', () => {
    const engine = opened()
    engine.retakeFreeze.mockClear()
    pickIn('Keyer', 'inverted')
    expect(engine.retakeFreeze).toHaveBeenCalledTimes(1)
  })
})
