import { describe, expect, it } from 'vitest'

import { knobsPart, onList } from './onList'
import { CLEAN, FIRST_MIX } from './scene'

import type { Scene } from './scene'

const up: Scene = {
  ...CLEAN,
  look: { name: 'pictureSearch', strength: 1, rolled: false },
  mix: null,
  keyer: null,
}
const noB = { kind: null, pattern: null }

describe('what is on the picture', () => {
  it('is the look alone when nothing else is', () => {
    expect(onList(up, noB).map(o => o.kind)).toEqual(['look'])
  })

  it('lists each look stacked on it with its weight, leaving out the zeros', () => {
    const list = onList(
      { ...up, layers: { trackingBand: 0.4, wornTape: 0 } },
      noB,
    )
    expect(list).toEqual([
      expect.objectContaining({ kind: 'look', name: 'pictureSearch' }),
      expect.objectContaining({
        kind: 'layer',
        name: 'trackingBand',
        weight: 0.4,
      }),
    ])
  })

  it('names moved knobs and the picture on B', () => {
    const list = onList(
      { ...up, tweaks: { srcNoiseLevel: 3 }, mix: FIRST_MIX },
      { kind: 'pattern', pattern: 'bars' },
    )
    expect(list.map(o => o.label)).toContain('knobs')
    expect(list.map(o => o.label)).toContain('B: bars')
  })

  it('shows the colour key in place of B, and leaves the person key to its switch', () => {
    const b = { kind: 'same', pattern: null } as const
    expect(
      onList({ ...up, keyer: { by: 'colour', hue: 120, backing: null } }, b).at(
        -1,
      )?.label,
    ).toBe('colour key')
    expect(onList({ ...up, keyer: { by: 'person' } }, b)).toHaveLength(1)
  })
})

describe('where the knobs chip goes', () => {
  it('opens the preset part for a knob of the preset', () => {
    expect(knobsPart({ ...up, tweaks: { srcNoiseLevel: 3 } })).toBe('look')
  })

  it('opens the loop part whose knob moved', () => {
    expect(knobsPart({ ...up, tweaks: { cfbGain: 1.2 } })).toBe('mixer')
    expect(knobsPart({ ...up, tweaks: { fbZoom: 1.1 } })).toBe('camera')
  })
})
