import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { hearKicks, punchIn } from './kicks'
import { wobble } from './looks'

import type { ModSlot } from '../core/controls'
import type { Voice } from '../core/signal/songscore'

let clock = 0

beforeEach(() => {
  clock = 1000
  vi.spyOn(performance, 'now').mockImplementation(() => clock)
})
afterEach(() => vi.restoreAllMocks())

const listening = () => {
  const frames = new Set<() => void>()
  const beats = new Set<(voice: Voice) => void>()
  const audioState = {
    hit: 0,
    onFrame: (cue: () => void) => {
      frames.add(cue)
      return () => {
        frames.delete(cue)
      }
    },
  }
  let kicks = 0
  const stop = hearKicks(
    // Only the envelope and its frames are read.
    { audioState } as unknown as Parameters<typeof hearKicks>[0],
    hear => {
      beats.add(hear)
      return () => {
        beats.delete(hear)
      }
    },
    () => kicks++,
  )
  return {
    stop,
    heard: () => kicks,
    beat: (voice: Voice) => {
      for (const hear of beats) hear(voice)
    },
    frame: (hit: number) => {
      clock += 16
      audioState.hit = hit
      for (const cue of frames) cue()
    },
    listeners: () => frames.size + beats.size,
  }
}

describe('hearing the kicks', () => {
  test('a kick from a score and the jump it makes in the envelope are one', () => {
    const sound = listening()
    sound.beat('kick')
    sound.frame(1)
    expect(sound.heard()).toBe(1)
    sound.frame(0.6)
    clock += 400
    sound.beat('hat')
    sound.beat('kick')
    expect(sound.heard()).toBe(2)
  })

  test('a sound with no score is heard by its envelope, once a kick', () => {
    const sound = listening()
    for (const hit of [0, 0.1, 1, 0.8, 0.6]) sound.frame(hit)
    expect(sound.heard()).toBe(1)
    clock += 400
    for (const hit of [0.1, 0.9, 0.7]) sound.frame(hit)
    expect(sound.heard()).toBe(2)
  })

  test('stopping takes both listeners out', () => {
    const sound = listening()
    sound.stop()
    expect(sound.listeners()).toBe(0)
  })
})

test('the picture punches in once, and never on top of a punch the page has', () => {
  const engine = {
    slots: [] as ModSlot[],
    getModSlots: () => engine.slots,
    playShot: vi.fn(),
  }
  punchIn(engine)
  expect(engine.playShot).toHaveBeenCalledTimes(1)
  engine.slots = [wobble(1, 'crtZoom', 'hit', 1, 0.01, [0.25, 12])]
  punchIn(engine)
  expect(engine.playShot).toHaveBeenCalledTimes(1)
})
