import { describe, expect, it, vi } from 'vitest'

import { PARAM_BYTES, PARAM_DEFS, patchParams } from './prelude'

const slotOf = (name: string) => PARAM_DEFS.findIndex(([n]) => n === name) * 4

describe('patchParams', () => {
  it('writes a non-finite field as 0 so a feedback servo never latches NaN', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const out = new ArrayBuffer(PARAM_BYTES)
    patchParams(out, { vRollRate: Infinity, vHold: 0.5 })
    expect(new DataView(out).getFloat32(slotOf('vRollRate'), true)).toBe(0)
    expect(new DataView(out).getFloat32(slotOf('vHold'), true)).toBe(0.5)
    patchParams(out, { vRollRate: Number.NaN })
    expect(new DataView(out).getFloat32(slotOf('vRollRate'), true)).toBe(0)
    error.mockRestore()
  })
})
