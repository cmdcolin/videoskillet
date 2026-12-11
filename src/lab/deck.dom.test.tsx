import { act, renderHook } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'

import { useDeck } from './deck'

import type { Engine } from '../core/gpu/pipeline'

const fakeEngine = () =>
  ({ applyControls: vi.fn(), setCaption: vi.fn() }) as unknown as Engine

const fakeVideo = (currentTime: number) => {
  const video = document.createElement('video')
  video.currentTime = currentTime
  const pause = vi.spyOn(video, 'pause').mockImplementation(() => {})
  const play = vi.spyOn(video, 'play').mockResolvedValue()
  return { video, pause, play }
}

describe('useDeck rewind', () => {
  test('pauses the video and seeks back once per finished seek', () => {
    const { video, pause } = fakeVideo(10)
    const { result } = renderHook(() => useDeck(fakeEngine(), video, true))
    act(() => result.current.press('rew'))
    expect(pause).toHaveBeenCalled()
    const afterFirst = video.currentTime
    expect(afterFirst).toBeLessThan(10)
    act(() => {
      video.dispatchEvent(new Event('seeked'))
    })
    expect(video.currentTime).toBeLessThan(afterFirst)
  })

  test('resumes playing when another key is pressed', () => {
    const { video, play } = fakeVideo(10)
    const { result } = renderHook(() => useDeck(fakeEngine(), video, true))
    act(() => result.current.press('rew'))
    act(() => result.current.press('play'))
    expect(play).toHaveBeenCalled()
  })

  test('returns to play at the start of the tape', () => {
    const { video } = fakeVideo(0.01)
    const { result } = renderHook(() => useDeck(fakeEngine(), video, true))
    act(() => result.current.press('rew'))
    expect(video.currentTime).toBe(0)
    expect(result.current.transport).toBe('play')
  })
})
