import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { useForeground, usePictureOnB } from './broadcast'
import { asEngine, fakeEngine } from './fakeEngine'

import type { Cutter } from './cutout'

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(load)
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      width = 0
    },
  )
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const load = vi.fn()

const cutterThat = () => {
  const frame = new OffscreenCanvas(4, 3)
  const halt = vi.fn()
  const cutter = vi.fn<Cutter>((_video, onFrame) => {
    onFrame(frame)
    return Promise.resolve(halt)
  })
  return { cutter, halt, frame }
}

const CLIP = 'https://example.com/clip.mp4'

test('a cutter hands its frames to deck B', async () => {
  const engine = fakeEngine()
  const { cutter, frame } = cutterThat()
  renderHook(() => useForeground(asEngine(engine), CLIP, cutter))
  await act(() => Promise.resolve())
  expect(engine.setImageSourceB).toHaveBeenCalledWith(frame)
})

test('dropping the cutter puts the clip back on deck B without reloading it', async () => {
  const engine = fakeEngine()
  const { cutter, halt } = cutterThat()
  const initialProps: { cut: Cutter | null } = { cut: cutter }
  const { result, rerender } = renderHook(
    ({ cut }: { cut: Cutter | null }) =>
      useForeground(asEngine(engine), CLIP, cut),
    { initialProps },
  )
  await act(() => Promise.resolve())
  engine.setVideoSourceB.mockClear()
  load.mockClear()
  rerender({ cut: null })
  expect(halt).toHaveBeenCalledTimes(1)
  expect(engine.setVideoSourceB).toHaveBeenLastCalledWith(result.current)
  expect(load).not.toHaveBeenCalled()
  expect(result.current.src).toBe(CLIP)
})

test('a cutter that fails to open leaves the clip whole on deck B', async () => {
  const engine = fakeEngine()
  const cutter: Cutter = () => Promise.reject(new Error('no model'))
  const { result } = renderHook(() =>
    useForeground(asEngine(engine), CLIP, cutter),
  )
  engine.setVideoSourceB.mockClear()
  await act(() => Promise.resolve())
  expect(engine.setVideoSourceB).toHaveBeenLastCalledWith(result.current)
  expect(engine.setImageSourceB).not.toHaveBeenCalled()
})

test('a picture the GPU will not take on B leaves static there', () => {
  const engine = fakeEngine()
  engine.setImageSourceB.mockImplementation(() => {
    throw new TypeError('Failed to copy content from external image')
  })
  const bitmap = {} as ImageBitmap
  renderHook(() => usePictureOnB(asEngine(engine), { kind: 'image', bitmap }))
  expect(engine.setNoiseSourceB).toHaveBeenCalledWith(1)
})
