import { describe, expect, test } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import {
  boardFrom,
  boardParam,
  deckFrom,
  deckParam,
  modsFrom,
  modsParam,
} from './sessionLink'

import type { ModSlot } from '../core/controls'

describe('the session link', () => {
  test('carries the board as its controls off stock', () => {
    const board = { ...DEFAULT_CONTROLS, bKey: 1, cfbHold: 29, fbMix: 0.82 }
    expect(boardFrom(boardParam(board))).toEqual(board)
    expect(boardParam(DEFAULT_CONTROLS)).toBe('')
  })

  test('carries modulation slot by slot', () => {
    const slots: ModSlot[] = [
      {
        id: 2,
        target: 'synthDelayUs',
        source: 'lorenz',
        rateHz: 0.25,
        depth: 0.3,
        min: 0,
        max: 20,
      },
    ]
    expect(modsFrom(modsParam(slots))).toEqual(slots)
  })

  test('carries a clip or a station on deck B, and nothing of the reader’s own', () => {
    expect(deckFrom(deckParam({ kind: 'clip', clip: 2 })!)).toEqual({
      kind: 'clip',
      clip: 2,
    })
    expect(
      deckFrom(deckParam({ kind: 'station', channel: 5, take: 3 })!),
    ).toEqual({ kind: 'station', channel: 5, take: 3 })
    expect(
      deckParam({
        kind: 'file',
        url: 'blob:x',
        cut: 'person',
      }),
    ).toBeNull()
  })
})
