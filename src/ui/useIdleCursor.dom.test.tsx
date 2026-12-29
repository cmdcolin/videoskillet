// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { IDLE_CURSOR_MS, useIdleCursor } from './useIdleCursor'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

const idle = () => document.documentElement.hasAttribute('data-idle-cursor')

test('hides the cursor after a rest and shows it on the next move', () => {
  const { rerender, unmount } = renderHook(
    ({ on }: { on: boolean }) => useIdleCursor(on),
    { initialProps: { on: true } },
  )
  vi.advanceTimersByTime(IDLE_CURSOR_MS)
  expect(idle()).toBe(true)
  window.dispatchEvent(new Event('pointermove'))
  expect(idle()).toBe(false)
  vi.advanceTimersByTime(IDLE_CURSOR_MS)
  rerender({ on: false })
  expect(idle()).toBe(false)
  vi.advanceTimersByTime(IDLE_CURSOR_MS)
  expect(idle()).toBe(false)
  unmount()
})
