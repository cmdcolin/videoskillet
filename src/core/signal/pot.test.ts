import { describe, expect, it } from 'vitest'

import { potShares } from './pot'

describe('potShares', () => {
  it('passes each source at about unity from its own end of the track', () => {
    expect(potShares(0).a).toBeGreaterThan(0.95)
    expect(potShares(1).b).toBeGreaterThan(0.95)
  })

  it('leaves the far source mostly out at the ends', () => {
    expect(potShares(0).b).toBeLessThan(0.1)
    expect(potShares(1).a).toBeLessThan(0.1)
  })

  it('shares the middle evenly, at well under unity in total', () => {
    const { a, b } = potShares(0.5)
    expect(a).toBeCloseTo(b, 6)
    expect(a + b).toBeLessThan(0.5)
  })
})
