import {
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

const SUBCARRIER_CYCLE_US = 1 / 3.579545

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

const echoPad = () => screen.queryByRole('group', { name: 'Echoes' })

describe('the chroma key story', () => {
  test('opens in the clear on the colour loop with its wobble', () => {
    const engine = opened()
    const { scramble, cfbMix, cfbReturn } = engine.getControls()
    expect(scramble).toBe(0)
    expect(cfbMix).toBeGreaterThan(0)
    expect(cfbReturn).toBe(1)
    expect(engine.getModSlots().length).toBeGreaterThan(0)
  })

  test('shows the echo pad only on the echo patches', () => {
    opened()
    expect(echoPad()).toBeNull()
    pickIn('Mixer', 'ring echoes')
    expect(echoPad()).not.toBeNull()
    pickIn('Mixer', 'unlocked deck')
    expect(echoPad()).toBeNull()
    pickIn('Mixer', 'white echoes')
    expect(echoPad()).not.toBeNull()
  })

  test.each(['ring echoes', 'white echoes'])(
    'delays the %s by pairs of lines and whole subcarrier cycles',
    name => {
      const engine = opened()
      pickIn('Mixer', name)
      const { cfbLines, cfbDelayUs } = engine.getControls()
      expect(Math.abs(cfbLines) % 2).toBe(0)
      const cycles = cfbDelayUs / SUBCARRIER_CYCLE_US
      expect(cycles).toBeCloseTo(Math.round(cycles), 6)
    },
  )

  test('a clean mixer leaves no loop, no wobble and deck B locked', () => {
    const engine = opened()
    pickIn('Mixer', 'unlocked deck')
    pickIn('Mixer', 'clean')
    const { cfbMix, fbMix, bGenlock, bGain } = engine.getControls()
    expect([cfbMix, fbMix, bGenlock, bGain]).toEqual([0, 0, 1, 1])
    expect(engine.getModSlots()).toEqual([])
  })

  test('keeps the fill when the mixer patch changes', () => {
    const engine = opened()
    pickIn('Fill', 'freeze')
    pickIn('Mixer', 'two loops')
    expect(engine.getControls().bKeyFill).toBe(3)
  })
})
