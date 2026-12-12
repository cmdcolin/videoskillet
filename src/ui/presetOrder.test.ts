import { describe, expect, it } from 'vitest'

import { GROUP_ORDER, LEADS, LOOP_GROUP, groupPresets } from './presetOrder'
import { PRESETS, PRESET_BY_NAME, waitsForHit } from './presets'

describe('the preset catalog order', () => {
  it('names only presets and groups that exist', () => {
    expect(LEADS.filter(n => !PRESET_BY_NAME.has(n))).toEqual([])
    const groups = new Set(PRESETS.map(p => p.group))
    expect(GROUP_ORDER.filter(g => !groups.has(g))).toEqual([])
    expect([...groups].filter(g => !GROUP_ORDER.includes(g))).toEqual([])
  })

  it('opens on the loops and leaves the chyron for last', () => {
    const names = groupPresets(PRESETS).map(g => g.name)
    expect(names.slice(0, 2)).toEqual(['Clean', LOOP_GROUP])
    expect(names.at(-1)).toBe('Switcher')
  })

  it('leads each group with its picks and ends it with presets that wait for a hit', () => {
    for (const g of groupPresets(PRESETS)) {
      const picks = g.defs.filter(p => LEADS.includes(p.name))
      expect(g.defs.slice(0, picks.length)).toEqual(picks)
      const firstHit = g.defs.findIndex(
        p => waitsForHit(p) && !LEADS.includes(p.name),
      )
      if (firstHit !== -1)
        expect(g.defs.slice(firstHit).every(waitsForHit)).toBe(true)
    }
  })

  it('keeps every preset', () => {
    expect(groupPresets(PRESETS).flatMap(g => g.defs)).toHaveLength(
      PRESETS.length,
    )
  })
})
