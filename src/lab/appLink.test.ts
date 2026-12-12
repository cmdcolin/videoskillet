import { expect, test } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { appLink } from './appLink'

test('lists only the controls that differ from the defaults', () => {
  const href = appLink(
    { ...DEFAULT_CONTROLS, noiseIre: 9 },
    'https://example.test/lab/',
  )
  expect(href).toBe('https://example.test/app/#set=noiseIre:9')
})
