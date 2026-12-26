import { beforeEach, describe, expect, it, vi } from 'vitest'

import { putPicture } from './putPicture'

const reportError = vi.hoisted(() => vi.fn())
vi.mock('./errorLog', () => ({ reportError }))

const refuse = () => {
  throw new TypeError('Failed to copy content from external image')
}

beforeEach(() => reportError.mockClear())

describe('putPicture', () => {
  it('puts the picture up and leaves the fallbacks alone', () => {
    const bars = vi.fn()
    const snow = vi.fn()
    expect(putPicture(() => {}, bars, snow)).toBeNull()
    expect(bars).not.toHaveBeenCalled()
    expect(snow).not.toHaveBeenCalled()
    expect(reportError).not.toHaveBeenCalled()
  })

  it('shows bars, and reports the refusal, when the picture will not copy', () => {
    const bars = vi.fn()
    const snow = vi.fn()
    expect(putPicture(refuse, bars, snow)).toBeInstanceOf(TypeError)
    expect(bars).toHaveBeenCalledOnce()
    expect(snow).not.toHaveBeenCalled()
    expect(reportError).toHaveBeenCalledOnce()
  })

  it('shows static when the bars will not copy either', () => {
    const snow = vi.fn()
    expect(putPicture(refuse, refuse, snow)).toBeInstanceOf(TypeError)
    expect(snow).toHaveBeenCalledOnce()
  })
})
