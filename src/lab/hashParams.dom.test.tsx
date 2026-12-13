import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { fakeEngine, storyProps } from './fakeEngine'
import { hashWith, readParam, writeParam } from './hashParams'
import { FeedbackPanel } from './stories/feedback'

vi.mock('./broadcast', () => ({ useBroadcast: () => {} }))

afterEach(() => {
  cleanup()
  location.hash = ''
})

const loopOpened = (hash: string) => {
  location.hash = hash
  render(<FeedbackPanel {...storyProps(fakeEngine())} />)
  const checked = screen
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
    expect(loopOpened('#story=feedback&loop=held')).toBe('Held frame')
    expect(loopOpened('#story=feedback&loop=nonsense')).toBe('Colour wire')
    expect(loopOpened('#story=feedback')).toBe('Colour wire')
  })
})
