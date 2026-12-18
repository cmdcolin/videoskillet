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

test('adds the modulation as the engine holds it', () => {
  const href = appLink(DEFAULT_CONTROLS, 'https://example.test/lab/', [
    {
      id: 1000,
      source: 'sine',
      rateHz: 0.5,
      depth: 0.25,
      target: 'noiseIre',
      min: 0,
      max: 20,
    },
    {
      id: 1001,
      source: 'sine',
      rateHz: 0.2,
      depth: 0.4,
      target: 'bayDepth1',
      bay: { slot: 1000, field: 'depth' },
      min: 0,
      max: 1,
    },
  ])
  expect(href).toBe(
    'https://example.test/app/#set=&labmod=1000:noiseIre:sine:0.5:0.25:0:20,1001:bayDepth1:sine:0.2:0.4:0:1:1000:depth',
  )
})
