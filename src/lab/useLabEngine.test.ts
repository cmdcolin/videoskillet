import { expect, test } from 'vitest'

import { asEngine, fakeEngine } from './fakeEngine'
import { show } from './useLabEngine'

test('a set with nothing tuned in shows static', () => {
  const fake = fakeEngine()
  show(asEngine(fake), null)
  expect(fake.setNoiseSource).toHaveBeenCalledWith(1)
})

test('shows static when the GPU will not take the still', () => {
  const fake = fakeEngine()
  fake.setImageSource.mockImplementation(() => {
    throw new TypeError('Failed to copy content from external image')
  })
  const bitmap = { width: 4, height: 3 } as ImageBitmap
  show(asEngine(fake), { kind: 'image', bitmap })
  expect(fake.setNoiseSource).toHaveBeenCalledWith(1)
})
