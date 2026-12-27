import { afterAll, describe, expect, it, vi } from 'vitest'

import { createPlayer } from './bender/player.js'
import { FEEDBACK_PEDALS } from './feedbackPedals'
import { LOOP_PEDALS } from './loopPedals'
import { PICTURE_PEDALS, SOCKETS } from './picturePedals'

vi.stubGlobal(
  'AudioWorkletNode',
  class {
    port = { postMessage: vi.fn(), onmessage: null }
  },
)
afterAll(() => {
  vi.unstubAllGlobals()
})

// The bend each mix setting belongs to, by bender's slot number.
const BENDS: Record<string, number> = {
  ringMix: 1,
  crushMix: 2,
  clipMix: 3,
  combMix: 4,
  glitchMix: 5,
  filtMix: 6,
  shiftMix: 7,
  octMix: 8,
  codecMix: 9,
  rackMix: 10,
  radioMix: 11,
  tvMix: 12,
}

const corners = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
] as const

const patchesOf = (pedal: (typeof PICTURE_PEDALS)[number]) =>
  [pedal.start, ...corners].map(([x, y]) => pedal.patch(x, y))

describe.each([
  ['live', PICTURE_PEDALS],
  ['loop', LOOP_PEDALS],
  ['feedback', FEEDBACK_PEDALS],
])('%s pedals', (_, pedals) => {
  it('has unique ids', () => {
    const ids = pedals.map(p => p.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it.each(pedals)('$id starts on its pad', ({ start }) => {
    for (const v of start) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
    }
  })

  it.each(pedals)('$id has finite settings', pedal => {
    for (const patch of patchesOf(pedal))
      for (const value of Object.values(patch))
        expect(Number.isFinite(value)).toBe(true)
  })

  it.each(pedals)('$id has its bends in a socket', pedal => {
    const socketed = new Set(Object.values(SOCKETS))
    for (const patch of patchesOf(pedal))
      for (const [key, value] of Object.entries(patch))
        if (key in BENDS && value > 0) expect(socketed).toContain(BENDS[key])
  })

  it.each(pedals)('$id uses settings bender accepts', pedal => {
    const player = createPlayer({} as BaseAudioContext, vi.fn())
    for (const patch of patchesOf(pedal))
      expect(() => player.put({ ...SOCKETS, ...patch })).not.toThrow()
  })
})
