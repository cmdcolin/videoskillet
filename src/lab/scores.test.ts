import { describe, expect, it } from 'vitest'

import { BREAKBEAT_SCORE, FAST_SCORE, TECHNO_SCORE } from './scores'

describe('the loops’ scores', () => {
  it('put a kick on every beat of the techno loop', () => {
    expect(TECHNO_SCORE.kick).toEqual(
      Array.from({ length: 16 }, (_, beat) => beat * 4),
    )
  })

  it('drop the fast loop’s kicks for the snare roll in its last half bar', () => {
    expect(FAST_SCORE.kick).toHaveLength(14)
    expect(FAST_SCORE.kick.at(-1)).toBe(52)
    expect(FAST_SCORE.backbeat.filter(n => n >= 56)).toHaveLength(8)
  })

  it('put the breakbeat’s snare on two and four', () => {
    expect(BREAKBEAT_SCORE.backbeat.slice(0, 2)).toEqual([4, 12])
  })

  it('give each loop four bars of sixteenths', () => {
    for (const score of [TECHNO_SCORE, FAST_SCORE, BREAKBEAT_SCORE])
      expect(score.steps).toBe(64)
  })
})
