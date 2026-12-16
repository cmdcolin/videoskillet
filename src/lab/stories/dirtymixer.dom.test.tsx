import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { DirtymixerPanel } from './dirtymixer'

vi.mock('../broadcast', () => ({
  ROOM: { dry: 1, reverb: 0 },
  useBroadcast: () => {},
  useSecondPicture: () => {},
}))

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  location.hash = ''
  vi.restoreAllMocks()
})

describe('the dirty mixer', () => {
  test('names the cross button for the lead it crosses', () => {
    const engine = fakeEngine()
    render(<DirtymixerPanel {...storyProps(engine)} />)
    const cross = screen.getByRole('button', { name: 'deck B lead crossed' })
    expect(cross.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(cross)
    expect(engine.getControls().bPolarity).toBe(1)
    expect(cross.getAttribute('aria-pressed')).toBe('true')
  })

  test('locks deck B to deck A, and the deck B reset unlocks it', () => {
    const engine = fakeEngine()
    render(<DirtymixerPanel {...storyProps(engine)} />)
    expect(engine.getControls().bGenlock).toBe(0)
    fireEvent.click(screen.getByRole('radio', { name: 'on' }))
    expect(engine.getControls().bGenlock).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: 'Reset deck B' }))
    expect(engine.getControls().bGenlock).toBe(0)
  })
})
