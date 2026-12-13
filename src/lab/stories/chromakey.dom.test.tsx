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
  test('opens in the clear with the echo loop running', () => {
    const { scramble, cfbMix } = opened().getControls()
    expect(scramble).toBe(0)
    expect(cfbMix).toBeGreaterThan(0)
  })

  test('shows the echo pad only while the loop is running', () => {
    opened()
    expect(echoPad()).not.toBeNull()
    pickIn('Echoes', 'off')
    expect(echoPad()).toBeNull()
    pickIn('Echoes', 'steps')
    expect(echoPad()).not.toBeNull()
  })

  test.each(['trail', 'steps'])(
    'delays the %s echoes by pairs of lines and whole subcarrier cycles',
    name => {
      const engine = opened()
      pickIn('Echoes', name)
      const { cfbLines, cfbDelayUs } = engine.getControls()
      expect(Math.abs(cfbLines) % 2).toBe(0)
      const cycles = cfbDelayUs / SUBCARRIER_CYCLE_US
      expect(cycles).toBeCloseTo(Math.round(cycles), 6)
    },
  )

  test('keeps the fill when the echoes change', () => {
    const engine = opened()
    pickIn('Fill', 'freeze')
    pickIn('Echoes', 'steps')
    expect(engine.getControls().bKeyFill).toBe(3)
  })
})
