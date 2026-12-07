import { describe, expect, test } from 'vitest'

import { lookResetKeeps } from './lookReset'

const look = (name: string) => ({ name, strength: 1, rolled: false })

describe('lookResetKeeps', () => {
  test('keeps a loop knob the look does not show', () => {
    const keeps = lookResetKeeps(look('verticalHoldGone'), {})
    expect(keeps('fbMix')).toBe(true)
    expect(keeps('cfbGain')).toBe(true)
  })

  test("clears the look's own knobs and the set's", () => {
    const keeps = lookResetKeeps(look('verticalHoldGone'), {})
    expect(keeps('vHold')).toBe(false)
    expect(keeps('chromaGain')).toBe(false)
  })

  test('clears a loop knob the look shows', () => {
    const keeps = lookResetKeeps(look('runaway'), {})
    expect(keeps('fbMix')).toBe(false)
    expect(keeps('cfbGain')).toBe(true)
  })

  test('clears a loop knob a stacked look shows', () => {
    const keeps = lookResetKeeps(look('verticalHoldGone'), { runaway: 0.5 })
    expect(keeps('fbGain')).toBe(false)
  })

  test('with no look up, clears everything but the loop knobs', () => {
    const keeps = lookResetKeeps(null, {})
    expect(keeps('vHold')).toBe(false)
    expect(keeps('fbMix')).toBe(true)
  })
})
