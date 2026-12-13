import { describe, expect, it } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import {
  MIX_MODES,
  mixLabel,
  mixLevel,
  mixModeOf,
  mixPick,
  mixThrow,
  nextWipe,
} from './mixModel'

import type { Controls } from '../core/controls'

const at = (over: Partial<Controls>): Controls => ({
  ...DEFAULT_CONTROLS,
  ...over,
})

describe('the mini mixer', () => {
  it('reads the stock board as a dirty sum with B shut', () => {
    expect(mixModeOf(DEFAULT_CONTROLS)).toBe('sum')
    expect(mixLevel(DEFAULT_CONTROLS)).toBe(0)
  })

  it('reads back every mode it picks', () => {
    for (const m of MIX_MODES)
      expect(mixModeOf(mixPick(at({ bGain: 0.5 }), m))).toBe(m)
  })

  it('keeps the fader where it was across a change of mode', () => {
    const c = mixPick(at({ bGain: 0.3, aGain: 0.7 }), 'dissolve')
    expect(mixLevel(c)).toBeCloseTo(0.3)
    expect(mixLevel(mixPick(c, 'wipe'))).toBeCloseTo(0.3)
  })

  it('opens B fully for a key or an inset picked with the fader shut', () => {
    expect(mixLevel(mixPick(DEFAULT_CONTROLS, 'key'))).toBe(1)
    expect(mixLevel(mixPick(DEFAULT_CONTROLS, 'inset'))).toBe(1)
  })

  it('clears the other ways of combining when one is picked', () => {
    const c = mixPick(at({ pipMix: 1, bKey: 1, wipeMode: 2 }), 'dissolve')
    expect([c.pipMix, c.bKey, c.wipeMode, c.bGenlock]).toEqual([0, 0, 0, 1])
  })

  it('takes A down as B comes up on the dirty sum', () => {
    const c = mixThrow(DEFAULT_CONTROLS, 0.25)
    expect([c.aGain, c.bGain]).toEqual([0.75, 0.25])
  })

  it('opens B behind a wipe, so moving the edge shows something', () => {
    const c = mixThrow(mixPick(DEFAULT_CONTROLS, 'wipe'), 0.4)
    expect([c.wipePos, c.bGain]).toEqual([0.4, 1])
  })

  it('throws the inset level rather than the crossfade in inset mode', () => {
    const c = mixThrow(mixPick(DEFAULT_CONTROLS, 'inset'), 0.6)
    expect([c.pipMix, c.bGain]).toEqual([0.6, 0])
  })

  it('stays in inset mode when the inset fader is thrown to 0 and back', () => {
    const shut = mixThrow(mixPick(DEFAULT_CONTROLS, 'inset'), 0)
    expect(mixModeOf(shut)).toBe('inset')
    expect(mixLevel(shut)).toBe(0)
    const back = mixThrow(shut, 0.5)
    expect(mixModeOf(back)).toBe('inset')
    expect([back.pipMix, back.bGain]).toEqual([0.5, 0])
  })

  it('leaves a preset alone when the mode it already uses is picked', () => {
    for (const c of [
      at({ aGain: 0.3, bGain: 0 }),
      at({ bGenlock: 1, bKey: -1, bGain: 0.6 }),
      at({ bGenlock: 1, pipMix: 0.4, bGain: 0.2 }),
      at({ bGenlock: 1, bGain: 0.3 }),
      at({ bGenlock: 1, wipeMode: 3, wipePos: 0.2, bGain: 0.5 }),
    ])
      expect(mixPick(c, mixModeOf(c))).toBe(c)
  })

  it('steps through the wipe shapes and names the one armed', () => {
    const c = mixPick(DEFAULT_CONTROLS, 'wipe')
    expect(mixLabel(c, 'wipe')).toBe('wipe ↔')
    expect(mixLabel(nextWipe(c), 'wipe')).toBe('wipe ↕')
    expect(nextWipe(at({ wipeMode: 4 })).wipeMode).toBe(1)
    expect(mixLabel(DEFAULT_CONTROLS, 'wipe')).toBe('wipe')
  })
})
