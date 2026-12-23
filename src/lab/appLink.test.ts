import { expect, test } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { appLink } from './appLink'
import { NEBULA_URL } from './stories/chromakeyClips'

import type { OnSet } from './appLink'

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

const opened = (from: Partial<OnSet>) =>
  new URLSearchParams(
    new URL(
      appLink(DEFAULT_CONTROLS, 'https://example.test/lab/', [], {
        ...PLAIN,
        ...from,
      }),
    ).hash.slice(1),
  )

const PLAIN: OnSet = {
  channel: 4,
  take: 1,
  backdrop: null,
  own: 'station',
  deck: null,
  beat: false,
  caption: '',
}

test('carries the station clip on A and an empty deck B', () => {
  const q = opened({})
  expect(q.get('vurl')).toMatch(/\/videoskillet\/lab\/.+\.mp4$/)
  expect(q.get('srcb')).toBe('none')
  expect(q.get('labmissed')).toBe(null)
})

test('carries a picture an experiment brought, and the caption', () => {
  const q = opened({ backdrop: NEBULA_URL, caption: 'TONIGHT & 11' })
  expect(q.get('iurl')).toBe(NEBULA_URL)
  expect(q.get('vurl')).toBe(null)
  expect(q.get('caption')).toBe('TONIGHT & 11')
})

test('carries a keyed clip or a station on deck B', () => {
  expect(opened({ deck: { kind: 'clip', clip: 1 } }).get('vurlb')).toMatch(
    /\/flamenco-green-screen\.h264\.mp4$/,
  )
  const station = opened({ deck: { kind: 'station', channel: 5, take: 0 } })
  expect(station.get('vurlb')).toMatch(/\/videoskillet\/lab\/.+\.mp4$/)
  expect(station.get('vurlb')).not.toBe(opened({}).get('vurl'))
})

test('names what it cannot carry', () => {
  const q = opened({
    own: 'file',
    beat: true,
    deck: { kind: 'file', url: 'blob:x', cut: 'colour' },
  })
  expect(q.get('labmissed')).toBe('beat,a,b')
  expect(q.get('vurl')).toBe(null)
  expect(q.get('vurlb')).toBe(null)
})
