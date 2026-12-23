import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { useBroadcast } from './broadcast'
import guide from './tvGuide.json'

import type { Picture } from './useLabEngine'

test('names the show on every cut a station plays', () => {
  const shows: Record<string, { title?: string }> = guide.shows
  const untitled = guide.channels
    .flatMap(c => c.cuts)
    .filter(cut => shows[cut.show]?.title === undefined)
  expect(untitled).toEqual([])
})

describe('a station on the set', () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
    // jsdom leaves this undefined, where a browser has null.
    Object.defineProperty(HTMLMediaElement.prototype, 'error', {
      configurable: true,
      value: null,
    })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  const watch = () => {
    const made: HTMLVideoElement[] = []
    const create = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = create(tag)
      if (el instanceof HTMLVideoElement) made.push(el)
      return el
    })
    const put = vi.fn<(picture: Picture) => void>()
    const view = renderHook(({ take }) => useBroadcast(4, take, put), {
      initialProps: { take: 0 },
    })
    const canPlay = (video: HTMLVideoElement) =>
      act(() => {
        video.dispatchEvent(new Event('canplay'))
      })
    const onSet = () => {
      const picture = put.mock.lastCall?.[0]
      return picture?.kind === 'video' ? picture.el : null
    }
    return { ...view, made, put, canPlay, onSet }
  }

  test('keeps the old clip and its credit until the next one can play', () => {
    const { made, rerender, result, canPlay, onSet } = watch()
    const first = made[0]!
    canPlay(first)
    rerender({ take: 1 })
    expect(onSet()).toBe(first)
    expect(result.current?.take).toBe(0)
    expect(first.hasAttribute('src')).toBe(true)
    canPlay(made[1]!)
    expect(onSet()).toBe(made[1])
    expect(result.current?.take).toBe(1)
    expect(first.hasAttribute('src')).toBe(false)
  })

  test('waits for a clip to reach the place it starts from', () => {
    const { made, put, canPlay, onSet } = watch()
    const first = made[0]!
    Object.defineProperty(first, 'seeking', { value: true })
    canPlay(first)
    expect(put).not.toHaveBeenCalled()
    act(() => {
      first.dispatchEvent(new Event('seeked'))
    })
    expect(onSet()).toBe(first)
  })

  test('plays the clip it loaded ahead, without loading it twice', () => {
    const { made, rerender, canPlay } = watch()
    canPlay(made[0]!)
    expect(made).toHaveLength(2)
    expect(made[1]!.src).not.toBe(made[0]!.src)
    rerender({ take: 1 })
    expect(made).toHaveLength(2)
  })

  test('lets go of a clip that was skipped before it could play', () => {
    const { made, rerender, put, canPlay } = watch()
    rerender({ take: 1 })
    expect(made[0]!.hasAttribute('src')).toBe(false)
    canPlay(made[0]!)
    expect(put).not.toHaveBeenCalled()
  })

  test('unloads every clip when the story leaves', () => {
    const { made, canPlay, unmount } = watch()
    canPlay(made[0]!)
    unmount()
    expect(made.filter(v => v.hasAttribute('src'))).toEqual([])
  })
})
