import { afterEach, expect, it, vi } from 'vitest'

import { save } from '../ui/download'
import { deliver } from './deliver'

vi.mock('../ui/download', () => ({ save: vi.fn() }))

const shot = {
  blob: new Blob(['x']),
  name: 'a.png',
  url: '',
  video: false,
  saved: false,
}

const sharing = (error: DOMException) => {
  vi.stubGlobal('navigator', {
    canShare: () => true,
    share: () => Promise.reject(error),
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.mocked(save).mockReset()
})

it('downloads a shot the share sheet refuses', async () => {
  sharing(new DOMException('no', 'NotAllowedError'))
  expect(await deliver(shot)).toBe(true)
  expect(save).toHaveBeenCalledOnce()
})

it('leaves a second tap alone while the share sheet is open', async () => {
  sharing(new DOMException('busy', 'InvalidStateError'))
  expect(await deliver(shot)).toBe(false)
  expect(save).not.toHaveBeenCalled()
})

it('counts a shot shared through the sheet as saved', async () => {
  vi.stubGlobal('navigator', {
    canShare: () => true,
    share: () => Promise.resolve(),
  })
  expect(await deliver(shot)).toBe(true)
  expect(save).not.toHaveBeenCalled()
})
