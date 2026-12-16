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
  URL.createObjectURL = vi.fn(() => 'blob:own')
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
    const fix = view.getByRole('button', { name: 'Regulated' })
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
    expect(view.queryByRole('button', { name: 'Regulated' })).toBeNull()
    vi.useRealTimers()
  })

  test('starts with the supply regulated when the address says so', () => {
    location.hash = '#story=audioglitch&fix=1'
    const engine = fakeEngine()
    render(<AudioglitchPanel {...storyProps(engine)} />)
    expect(engine.getControls().audioLoad).toBe(0)
  })

  test('plays the reader\u2019s own file through the same lead, and pauses it', () => {
    location.hash = '#story=audioglitch'
    const engine = fakeEngine()
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play')
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    const input =
      view.container.querySelector<HTMLInputElement>('input[type=file]')!
    expect(input.accept).toBe('audio/*,video/*')
    const song = new File(['x'], 'song.mp3', { type: 'audio/mpeg' })
    fireEvent.change(input, { target: { files: [song] } })
    const key = view.getByRole('radio', { name: 'Audio file' })
    expect(key.getAttribute('aria-checked')).toBe('true')
    expect(view.getByRole('button', { name: 'song.mp3' })).toBeTruthy()
    const routed = engine.audioState.routeMedia.mock.lastCall?.[0] ?? []
    const own = play.mock.contexts.at(-1) as HTMLMediaElement
    expect(routed).toContain(own)
    expect(own.loop).toBe(true)
    window.dispatchEvent(new Event('pagehide'))
    expect(location.hash).toContain('sound=own')
    expect(location.hash).not.toContain('song')
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause')
    pause.mockClear()
    fireEvent.click(view.getByRole('radio', { name: 'Off' }))
    expect(pause.mock.contexts).toContain(own)
    expect(key.getAttribute('aria-checked')).toBe('false')
  })

  test('takes a sound file dropped on the page', () => {
    let take: ((file: File) => void) | null = null
    const view = render(
      <AudioglitchPanel
        {...storyProps(fakeEngine(), {
          onSoundFile: t => {
            take = t
            return () => {}
          },
        })}
      />,
    )
    act(() => take?.(new File(['x'], 'drop.wav', { type: 'audio/wav' })))
    expect(
      view
        .getByRole('radio', { name: 'Audio file' })
        .getAttribute('aria-checked'),
    ).toBe('true')
    expect(view.getByRole('button', { name: 'drop.wav' })).toBeTruthy()
  })

  test('listens to the microphone and lets it go', async () => {
    const engine = fakeEngine()
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    const mic = view.getByRole('radio', { name: 'Mic' })
    fireEvent.click(mic)
    await settle()
    expect(engine.audioState.enableMic).toHaveBeenCalledTimes(1)
    expect(mic.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(view.getByRole('radio', { name: 'Techno' }))
    expect(engine.audioState.disconnect).toHaveBeenCalledTimes(1)
    expect(mic.getAttribute('aria-checked')).toBe('false')
  })
})

describe('the throws', () => {
  test('A pulls the colour crystal and S flips the polarity, held while the key is down', () => {
    const engine = fakeEngine()
    render(<AudioglitchPanel {...storyProps(engine)} />)
    const release = vi.fn()
    engine.startFault.mockImplementation(() => release)
    fireEvent.keyDown(window, { key: 'a' })
    expect(engine.startFault.mock.lastCall?.[0]).toMatchObject({
      peak: { burstLock: 0 },
      held: true,
    })
    fireEvent.keyDown(window, { key: 's' })
    expect(engine.startFault.mock.lastCall?.[0].peak).toEqual({ invert: 1 })
    expect(release).not.toHaveBeenCalled()
  })
})
