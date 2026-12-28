import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { fakeEngine, storyProps } from './fakeEngine'
import { hashWith, keepParam, readParam, writeParam } from './hashParams'
import { EnhancerPanel } from './stories/enhancer'
import { FeedbackPanel } from './stories/feedback'
import { benchCodec } from './useHashState'

vi.mock('./broadcast', () => ({ useBroadcast: () => {} }))

afterEach(() => {
  cleanup()
  location.hash = ''
})

const loopOpened = (hash: string) => {
  location.hash = hash
  render(<FeedbackPanel {...storyProps(fakeEngine())} />)
  const checked = within(screen.getByRole('radiogroup', { name: 'Preset' }))
    .getAllByRole('radio')
    .find(radio => radio.getAttribute('aria-checked') === 'true')
  cleanup()
  return checked?.textContent
}

describe('lab hash params', () => {
  test('reads a named param and returns null when absent', () => {
    location.hash = '#story=slantroll&code=open'
    expect(readParam('code')).toBe('open')
    expect(readParam('set')).toBeNull()
  })

  test('hashWith keeps the other params', () => {
    location.hash = '#story=slantroll&set=walnut'
    expect(hashWith('story', 'booth')).toBe('#story=booth&set=walnut')
  })

  test('writeParam updates the hash without adding history', () => {
    location.hash = '#story=slantroll'
    const before = history.length
    writeParam('code', 'open')
    expect(location.hash).toBe('#story=slantroll&code=open')
    expect(history.length).toBe(before)
  })

  test('the feedback loop comes from the hash and falls back to the first', () => {
    expect(loopOpened('#story=feedback&loop=echoes')).toBe('torn echoes')
    expect(loopOpened('#story=feedback&loop=nonsense')).toBe('both loops')
    expect(loopOpened('#story=feedback')).toBe('both loops')
  })

  test('kept settings reach the hash in one write after a pause', () => {
    vi.useFakeTimers()
    location.hash = '#story=enhancer'
    keepParam('fault', '0.4')
    keepParam('fault', '0.5')
    expect(readParam('fault')).toBeNull()
    vi.advanceTimersByTime(400)
    expect(location.hash).toBe('#story=enhancer&fault=0.5')
    keepParam('fault', null)
    vi.advanceTimersByTime(400)
    expect(location.hash).toBe('#story=enhancer')
    vi.useRealTimers()
  })

  test('a setting kept under one story is dropped once the story changes', () => {
    vi.useFakeTimers()
    location.hash = '#story=enhancer'
    keepParam('fault', '0.5')
    history.replaceState(null, '', '#story=feedback')
    vi.advanceTimersByTime(400)
    expect(location.hash).toBe('#story=feedback')
    vi.useRealTimers()
  })

  test('a bench keeps only the controls that moved off its start', () => {
    const start = { ...DEFAULT_CONTROLS, hHold: 0.15 }
    const codec = benchCodec(start)
    const moved = { ...start, hDetuneHz: 80, vHold: 0.3 }
    const text = codec.write(moved)
    expect(text).toBe('vHold:0.3,hDetuneHz:80')
    expect(codec.read(text)).toEqual(moved)
    expect(codec.read('nonsense:3,hDetuneHz:x')).toEqual(start)
  })

  test('the enhancer opens on the bend and fault in the hash and writes changes back', () => {
    vi.useFakeTimers()
    location.hash = '#story=enhancer&bend=snapping&fault=0.4'
    render(<EnhancerPanel {...storyProps(fakeEngine())} />)
    const bends = within(
      screen.getByRole('group', { name: 'Faults in the box' }),
    )
    expect(bends.getByRole('button', { pressed: true }).textContent).toBe(
      'snapping',
    )
    const fader = screen.getByRole('slider', { name: /Fault/ })
    expect((fader as HTMLInputElement).value).toBe('0.4')
    fireEvent.change(fader, { target: { value: '1' } })
    fireEvent.click(bends.getByRole('button', { name: 'ringing' }))
    fireEvent.click(bends.getByRole('button', { name: 'snapping' }))
    act(() => {
      vi.advanceTimersByTime(400)
    })
    expect(location.hash).toBe('#story=enhancer')
    vi.useRealTimers()
  })
})

test('a browser that blocks storage still opens the lab', async () => {
  vi.resetModules()
  const blocked = vi
    .spyOn(Storage.prototype, 'getItem')
    .mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
  const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError')
  })
  const fresh = await import('./hashParams')
  expect(() => fresh.forgetStories()).not.toThrow()
  expect(fresh.storyHash('torn', '')).toBe('#story=torn')
  blocked.mockRestore()
  full.mockRestore()
})
