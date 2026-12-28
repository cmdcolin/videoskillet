import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { useOwnPicture } from './ownPicture'

import type { Picture } from './useLabEngine'

afterEach(() => vi.restoreAllMocks())

const videoFile = () => new File(['x'], 'clip.mp4', { type: 'video/mp4' })

const settle = () => act(() => Promise.resolve())

describe('a picture of the reader’s own', () => {
  test('puts a dropped video on the screen and hands it back on Station', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    const pause = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => {})
    const revoke = vi.fn()
    URL.createObjectURL = vi.fn(() => 'blob:clip')
    URL.revokeObjectURL = revoke
    const put = vi.fn<(picture: Picture | null) => void>()
    const { result } = renderHook(() => useOwnPicture(put, vi.fn()))
    act(() => result.current.openFile(videoFile()))
    await settle()
    expect(result.current.from).toBe('file')
    expect(put.mock.lastCall?.[0]?.kind).toBe('video')
    act(() => result.current.station())
    expect(result.current.from).toBe('station')
    expect(put).toHaveBeenLastCalledWith(null, null)
    expect(pause).toHaveBeenCalled()
    expect(revoke).toHaveBeenCalledWith('blob:clip')
  })

  test('says so when a file will not play, and keeps the station', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(
      new Error('no'),
    )
    URL.createObjectURL = vi.fn(() => 'blob:bad')
    URL.revokeObjectURL = vi.fn()
    const put = vi.fn<(picture: Picture | null) => void>()
    const warn = vi.fn<(message: string | null) => void>()
    const { result } = renderHook(() => useOwnPicture(put, warn))
    act(() => result.current.openFile(videoFile()))
    await settle()
    expect(result.current.from).toBe('station')
    expect(put).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalled()
  })

  test('clears an earlier notice once a file plays', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    URL.createObjectURL = vi.fn(() => 'blob:clip')
    URL.revokeObjectURL = vi.fn()
    const warn = vi.fn<(message: string | null) => void>()
    const { result } = renderHook(() => useOwnPicture(vi.fn(), warn))
    act(() => result.current.openFile(videoFile()))
    await settle()
    expect(warn).toHaveBeenLastCalledWith(null)
  })

  test('says in its own words that the camera did not open', async () => {
    vi.stubGlobal('isSecureContext', true)
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: () =>
          Promise.reject(
            new DOMException(
              'Permission denied by user agent',
              'NotAllowedError',
            ),
          ),
      },
    })
    const warn = vi.fn<(message: string | null) => void>()
    const { result } = renderHook(() => useOwnPicture(vi.fn(), warn))
    act(() => result.current.camera())
    await settle()
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.lastCall?.[0]).not.toMatch(/agent|denied/i)
    vi.unstubAllGlobals()
  })
})
