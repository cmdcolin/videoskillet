import { describe, expect, it, vi } from 'vitest'
vi.mock('../sources/pattern', () => ({
  smpteBars: () => ({ bars: true }),
  sweep: () => ({}),
}))
import { restoreSlot } from './useEngine'

import type { VideoSlot } from './videoSlot'

const slotWith = (setImage: VideoSlot['setImage']) => {
  const setNoise = vi.fn()
  const slot = {
    ref: { current: null },
    setImage,
    setNoise,
    attach: vi.fn(),
  } as unknown as VideoSlot
  return { slot, setNoise }
}

const still = { kind: 'still', source: {}, aspect: 1 } as never

describe('restoreSlot', () => {
  it('falls back to a second picture when the saved still will not copy', () => {
    const setImage = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new TypeError('Failed to copy content from external image')
      })
      .mockImplementation(() => {})
    const { slot } = slotWith(setImage)
    expect(() => restoreSlot(slot, still)).not.toThrow()
    expect(setImage).toHaveBeenCalledTimes(2)
  })

  it('falls back to noise when the replacement will not copy either', () => {
    const setImage = vi.fn(() => {
      throw new TypeError('no copy')
    })
    const { slot, setNoise } = slotWith(setImage)
    expect(() => restoreSlot(slot, still)).not.toThrow()
    expect(setNoise).toHaveBeenCalledWith(0)
  })
})
