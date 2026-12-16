import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { AudioglitchPanel } from './audioglitch'

vi.mock('../techno', () => ({
  technoLoop: () => Promise.resolve('blob:techno'),
  breakbeatLoop: () => Promise.resolve('blob:break'),
  bassHit: () => Promise.resolve('blob:hit'),
}))

vi.mock('../broadcast', () => ({
  ROOM: { dry: 1, reverb: 0 },
  useBroadcast: () => {},
}))

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  location.hash = ''
  cleanup()
  vi.restoreAllMocks()
})

const settle = () => act(() => Promise.resolve())

describe('the audio story', () => {
  test('silences the loop while the set is off and brings it back on', async () => {
    const engine = fakeEngine()
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    await settle()
    const playing = engine.audioState.setVolume.mock.lastCall?.[0]
    expect(playing).toBeGreaterThan(0)
    view.rerender(<AudioglitchPanel {...storyProps(engine, { on: false })} />)
    expect(engine.audioState.setVolume).toHaveBeenLastCalledWith(0)
    view.rerender(<AudioglitchPanel {...storyProps(engine)} />)
    expect(engine.audioState.setVolume).toHaveBeenLastCalledWith(playing)
  })

  test('lights the Bass hit key with each kick', async () => {
    const engine = fakeEngine()
    const frames: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => {
      frames.push(cb)
      return frames.length
    })
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    await settle()
    const key = view.getByRole('button', { name: 'Bass hit' })
    fireEvent.click(key)
    engine.audioState.hit = 0.8
    act(() => frames.shift()?.(0))
    expect(key.style.getPropertyValue('--kick')).toBe('0.8')
    engine.audioState.hit = 1.4
    act(() => frames.shift()?.(0))
    expect(key.style.getPropertyValue('--kick')).toBe('1')
  })

  test('plays a Bass hit pressed before the kick has rendered', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play')
    const view = render(<AudioglitchPanel {...storyProps(fakeEngine())} />)
    fireEvent.click(view.getByRole('button', { name: 'Bass hit' }))
    expect(play).not.toHaveBeenCalled()
    await settle()
    expect(play).toHaveBeenCalledTimes(1)
  })

  test('a regulated supply takes the kick out of the scan circuits', () => {
    vi.useFakeTimers()
    location.hash = '#story=audioglitch'
    const engine = fakeEngine()
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    expect(engine.getControls().audioLoad).toBeGreaterThan(0)
    const fix = view.getByRole('button', { name: 'Regulated supply' })
    fireEvent.click(fix)
    expect(fix.getAttribute('aria-pressed')).toBe('true')
    expect(engine.getControls()).toMatchObject({
      audioLoad: 0,
      audioRoll: 0,
      audioTear: 0,
    })
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(location.hash).toContain('fix=1')
    fireEvent.click(view.getByRole('radio', { name: 'Deflection' }))
    expect(view.queryByRole('button', { name: 'Regulated supply' })).toBeNull()
    vi.useRealTimers()
  })

  test('starts with the supply regulated when the address says so', () => {
    location.hash = '#story=audioglitch&fix=1'
    const engine = fakeEngine()
    render(<AudioglitchPanel {...storyProps(engine)} />)
    expect(engine.getControls().audioLoad).toBe(0)
  })
})
