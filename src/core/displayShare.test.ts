import { afterEach, expect, test, vi } from 'vitest'

import { askForShare } from './displayShare'

const stream = {} as MediaStream
const stub = () => {
  const getDisplayMedia = vi.fn(() => Promise.resolve(stream))
  vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia } })
  return getDisplayMedia
}
afterEach(() => vi.unstubAllGlobals())

test('tells Chrome to stay on this page before the picker opens', async () => {
  const getDisplayMedia = stub()
  const setFocusBehavior = vi.fn()
  class Controller {
    setFocusBehavior = setFocusBehavior
  }
  vi.stubGlobal('CaptureController', Controller)
  await expect(askForShare({ video: true })).resolves.toBe(stream)
  expect(setFocusBehavior).toHaveBeenCalledWith('no-focus-change')
  expect(getDisplayMedia).toHaveBeenCalledWith({
    video: true,
    controller: expect.any(Controller) as unknown,
  })
  expect(setFocusBehavior.mock.invocationCallOrder[0]).toBeLessThan(
    getDisplayMedia.mock.invocationCallOrder[0]!,
  )
})

test('asks plainly in a browser without the setting', async () => {
  const getDisplayMedia = stub()
  vi.stubGlobal('CaptureController', undefined)
  await askForShare({ video: true })
  expect(getDisplayMedia).toHaveBeenCalledWith({ video: true })
})

test('rejects where the browser cannot share at all', async () => {
  vi.stubGlobal('navigator', {})
  await expect(askForShare({ video: true })).rejects.toThrow()
})
