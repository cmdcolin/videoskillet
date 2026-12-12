import { afterEach, describe, expect, test } from 'vitest'

import { hashWith, readParam, writeParam } from './hashParams'
import { loopFromHash } from './stories/feedback'

afterEach(() => {
  location.hash = ''
})

describe('lab hash params', () => {
  test('reads a named param and returns null when absent', () => {
    location.hash = '#story=warble&code=open'
    expect(readParam('code')).toBe('open')
    expect(readParam('set')).toBeNull()
  })

  test('hashWith keeps the other params', () => {
    location.hash = '#story=warble&set=walnut'
    expect(hashWith('story', 'booth')).toBe('#story=booth&set=walnut')
  })

  test('writeParam updates the hash without adding history', () => {
    location.hash = '#story=warble'
    const before = history.length
    writeParam('code', 'open')
    expect(location.hash).toBe('#story=warble&code=open')
    expect(history.length).toBe(before)
  })

  test('the feedback loop comes from the hash and falls back to the first', () => {
    location.hash = '#story=feedback&loop=held'
    expect(loopFromHash()).toBe(3)
    location.hash = '#story=feedback&loop=nonsense'
    expect(loopFromHash()).toBe(0)
    location.hash = '#story=feedback'
    expect(loopFromHash()).toBe(0)
  })
})
