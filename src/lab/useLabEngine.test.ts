import { expect, test } from 'vitest'

import { asEngine, fakeEngine } from './fakeEngine'
import { show } from './useLabEngine'

test('a set with nothing tuned in shows static', () => {
  const fake = fakeEngine()
  show(asEngine(fake), null)
  expect(fake.setNoiseSource).toHaveBeenCalledWith(1)
})
