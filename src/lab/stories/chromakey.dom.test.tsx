import { cleanup, fireEvent, render, screen } from '@testing-library/react'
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

const pick = (name: string) =>
  fireEvent.click(screen.getByRole('radio', { name }))

const storePad = () => screen.queryByRole('group', { name: 'Frame store' })

describe('the chroma key story', () => {
  test('shows the store pad only while the fill is the frame store', () => {
    opened()
    expect(storePad()).not.toBeNull()
    pick('freeze')
    expect(storePad()).toBeNull()
    pick('frame store')
    expect(storePad()).not.toBeNull()
  })

  test('opens the pad on a hold that records every capture on one colour frame', () => {
    const engine = opened()
    expect((engine.getControls().cfbHold + 1) % 2).toBe(0)
  })

  test('retakes the backdrop when the channel changes', () => {
    const engine = opened()
    pick('in the clear')
    expect(engine.retakeFreeze).toHaveBeenCalledTimes(1)
  })

  test('retakes the backdrop for the frame store and leaves a freeze alone', () => {
    const engine = opened()
    pick('freeze')
    expect(engine.retakeFreeze).not.toHaveBeenCalled()
    pick('frame store')
    expect(engine.retakeFreeze).toHaveBeenCalledTimes(1)
  })
})
