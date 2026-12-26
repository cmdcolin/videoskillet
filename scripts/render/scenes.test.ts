import { describe, expect, it } from 'vitest'

import { planScenes } from './scenes'

const plan = (raw: unknown, bpm: number | null = null) =>
  planScenes(raw, {
    fps: 60,
    bpm,
    leadOf: name => (name === 'roll' ? 30 : null),
  })

describe('planScenes', () => {
  it('starts each scene where the last one ends', () => {
    const p = plan([{ seconds: 2 }, { seconds: 1.5 }, { seconds: 1 }])
    expect(p.cues.map(c => c.at)).toEqual([0, 120, 210])
    expect(p.frames).toBe(270)
  })

  it('keeps beats on the song when a beat is not a whole frame', () => {
    const p = plan(
      Array.from({ length: 100 }, () => ({ beats: 1 })),
      140,
    )
    expect(p.cues[99]!.at).toBe(Math.round((99 * 60 * 60) / 140))
  })

  it('starts a fault early so its cut lands on the scene', () => {
    const p = plan([{ seconds: 1 }, { seconds: 1, arrive: 'roll' }])
    expect(p.cues[1]).toMatchObject({ at: 60, breakAt: 30 })
  })

  it.each([
    [[], 'not a list'],
    [{}, 'not a list'],
    [[{}], 'either seconds or beats'],
    [[{ seconds: 1, beats: 1 }], 'either seconds or beats'],
    [[{ beats: 4 }], '--bpm'],
    [[{ seconds: 0 }], 'shorter than a frame'],
    [[{ seconds: 1, clp: 'a.mp4' }], 'no field named clp'],
    [[{ seconds: '1' }], 'takes a number'],
    [[{ seconds: 1, start: 3 }], 'no clip'],
    [[{ seconds: 1, arrive: 'roll' }], 'no scene before it'],
    [[{ seconds: 1 }, { seconds: 1, arrive: 'wipe' }], 'cannot arrive by wipe'],
    [
      [{ seconds: 0.2 }, { seconds: 1, arrive: 'roll' }],
      'shorter than the roll',
    ],
    [[{ seconds: 1, over: 2 }], 'length of a morph'],
  ])('refuses %j', (raw, says) => {
    expect(() => plan(raw)).toThrow(says)
  })
})
