import { describe, expect, it } from 'vitest'

import { CARD_PRESETS } from './cardPresets'
import { GROUPS } from './controls'
import { boxForPatch, CHYRON_OPENS, SCHEMATICS } from './schematicKeys'

describe.each(SCHEMATICS)('schematic for $group', schematic => {
  const opens: Record<string, readonly string[]> = schematic.opens
  const boxed = Object.values(opens).flat()

  it('registers a group that exists', () => {
    expect(GROUPS.map(g => g.name)).toContain(schematic.group)
  })

  it('opens every registered key from some box and no other', () => {
    expect(new Set(boxed)).toEqual(new Set(schematic.keys))
  })

  it('opens each key from one box only', () => {
    const twice = boxed.filter((key, i) => boxed.indexOf(key) !== i)
    expect(twice).toEqual([])
  })

  it('registers only keys of its own group', () => {
    const group = GROUPS.find(g => g.name === schematic.group)
    const own = new Set<string>(group?.sliders.map(s => s.key))
    expect(schematic.keys.filter(key => !own.has(key))).toEqual([])
  })
})

it('registers each schematic group once', () => {
  const names = SCHEMATICS.map(s => s.group)
  expect(new Set(names).size).toBe(names.length)
})

const chyron = CARD_PRESETS.filter(
  p => p.group === 'Character generator (chyron)',
)
const boxFor = (name: string) =>
  boxForPatch(
    CHYRON_OPENS,
    chyron.find(p => p.name === name)!.patch,
    chyron.map(p => p.patch),
  )

describe('the box a card preset opens', () => {
  it('is the part the preset bent, past the keys every chip shares', () => {
    expect(boxFor('held rom pin')).toBe('address bus')
    expect(boxFor('page shuffle')).toBe('page bus')
    expect(boxFor('mis-timed key')).toBe('keyer')
  })

  it('is none when the patch touches no box', () => {
    expect(boxForPatch(CHYRON_OPENS, { cgSat: 1 }, [])).toBe(undefined)
  })
})
