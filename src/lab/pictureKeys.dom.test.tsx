import { act, renderHook } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'

import { usePictureKeys } from './pictureKeys'

import type { OwnPicture } from './ownPicture'

describe('stepping the picture from a remote', () => {
  test('goes on to the camera after a file dialog that chose nothing', () => {
    const own = {
      from: 'station',
      station: vi.fn(),
      camera: vi.fn(),
      openFile: vi.fn(),
    } as unknown as OwnPicture
    const { result } = renderHook(() => usePictureKeys(own))
    act(() => result.current.step())
    expect(own.camera).not.toHaveBeenCalled()
    act(() => result.current.step())
    expect(own.camera).toHaveBeenCalledTimes(1)
    act(() => result.current.step())
    expect(own.station).toHaveBeenCalledTimes(1)
  })
})
