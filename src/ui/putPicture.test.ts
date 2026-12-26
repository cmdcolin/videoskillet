import { beforeEach, describe, expect, it, vi } from 'vitest'

import { putPicture, putStillA, putStillB } from './putPicture'

const reportError = vi.hoisted(() => vi.fn())
vi.mock('./errorLog', () => ({ reportError }))
vi.mock('../sources/pattern', () => ({ smpteBars: () => 'bars' }))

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

describe('a still that will not copy', () => {
  const still = {} as ImageBitmap
  const refuseOnce = () => vi.fn().mockImplementationOnce(refuse)

  it('leaves bars on A', () => {
    const engine = { setImageSource: refuseOnce(), setNoiseSource: vi.fn() }
    putStillA(engine, still, 1)
    expect(engine.setImageSource.mock.calls).toEqual([[still, 1], ['bars']])
    expect(engine.setNoiseSource).not.toHaveBeenCalled()
  })

  it('leaves static on B when bars are refused too', () => {
    const engine = { setImageSourceB: vi.fn(refuse), setNoiseSourceB: vi.fn() }
    putStillB(engine, still)
    expect(engine.setNoiseSourceB).toHaveBeenCalledWith(1)
  })
})
