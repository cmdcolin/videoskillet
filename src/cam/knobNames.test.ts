import { describe, expect, it } from 'vitest'

import { SLIDER_BY_KEY } from '../ui/controls'
import { knobName } from './knobNames'
import { MIX_SHELF, SHELVES, lookKnobs } from './looks'
import { LOOP_KEYS } from './Loops'

const shown = () => {
  const looks = [...SHELVES, MIX_SHELF].flatMap(s => s.looks)
  const lookDefs = looks.flatMap(name =>
    lookKnobs({ name, strength: 1, rolled: false }),
  )
  const loopDefs = [...LOOP_KEYS].flatMap(k => {
    const def = [...SLIDER_BY_KEY.values()].find(d => d.key === k)
    return def === undefined ? [] : [def]
  })
  return [...new Set([...lookDefs, ...loopDefs])]
}

describe('knobName', () => {
  it('drops a note in brackets from a name it has no short one for', () => {
    const def = SLIDER_BY_KEY.get('vSize')
    expect(def?.label).toMatch(/\(/)
    expect(def === undefined ? '' : knobName(def)).toBe('v size')
  })

  it('names every knob the camera page shows in 14 characters or fewer', () => {
    const long = shown()
      .map(knobName)
      .filter(n => n.length > 14)
    expect(long).toEqual([])
  })
})
