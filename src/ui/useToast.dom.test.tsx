// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TOAST_MS, useToast } from './useToast'

describe('useToast', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('clears itself after a while', () => {
    const { result } = renderHook(() => useToast())
    act(() => {
      result.current[1]('storage is low')
    })
    expect(result.current[0]).toBe('storage is low')
    act(() => {
      vi.advanceTimersByTime(TOAST_MS)
    })
    expect(result.current[0]).toBe('')
  })

  it('waits again when the same message is shown again', () => {
    const { result } = renderHook(() => useToast())
    act(() => {
      result.current[1]('storage is low')
    })
    act(() => {
      vi.advanceTimersByTime(TOAST_MS - 1000)
      result.current[1]('storage is low')
    })
    act(() => {
      vi.advanceTimersByTime(TOAST_MS - 1000)
    })
    expect(result.current[0]).toBe('storage is low')
  })
})
