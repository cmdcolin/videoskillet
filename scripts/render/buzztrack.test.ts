import { describe, expect, test } from 'vitest'

import { buzzTrack } from './buzztrack'

const tap = (v: number) => Float32Array.of(v, v)

describe('the buzz track', () => {
  test('lays one tap to a frame', () => {
    expect([...buzzTrack([tap(1), tap(2)], [true, true])]).toEqual([1, 1, 2, 2])
  })

  test('a held frame sounds the tap before it', () => {
    expect([
      ...buzzTrack([tap(1), tap(2)], [true, false, false, true]),
    ]).toEqual([1, 1, 1, 1, 1, 1, 2, 2])
  })
})
