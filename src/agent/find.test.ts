import { describe, expect, it } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { distance, finder, nearest } from './find'
import { findPresets } from './link'
import { findControls } from './verbs'

const keys = (words: string, limit = 6) =>
  findControls(words, DEFAULT_CONTROLS, DEFAULT_CONTROLS, limit).map(c => c.key)

describe('finding a control by what it does', () => {
  it('reaches a control whose label has none of the words', () => {
    expect(keys('tape tear')).toContain('tbStickNs')
  })

  it('puts a control named outright first', () => {
    expect(keys('vertical hold')[0]).toBe('vHold')
  })

  it('says what a control waits for while its circuit is off', () => {
    const at = (now: typeof DEFAULT_CONTROLS) =>
      findControls('camera zoom', now, DEFAULT_CONTROLS, 10).find(
        c => c.key === 'fbZoom',
      )
    expect(at(DEFAULT_CONTROLS)?.needs).toContain('fbMix')
    expect(at({ ...DEFAULT_CONTROLS, fbMix: 0.5 })?.needs).toBeUndefined()
  })

  it('finds presets with a link that applies them', () => {
    const found = findPresets('vhs', 3)
    expect(found.map(p => p.link)).toContain('#preset=vhs')
  })

  it('finds nothing for words that are nowhere', () => {
    expect(keys('xyzzy plugh')).toEqual([])
  })

  it('ranks a rare word over a common one', () => {
    const find = finder(['tape hiss', 'tape hum', 'tape flutter'], name => ({
      key: name,
      label: name,
      group: '',
      prose: '',
    }))
    expect(find('tape flutter', 3)[0]).toBe('tape flutter')
  })
})

describe('the nearest name', () => {
  it('counts edits', () => {
    expect(distance('hold', 'hold')).toBe(0)
    expect(distance('hold', 'cold')).toBe(1)
    expect(distance('', 'ab')).toBe(2)
  })

  it('takes a slip of the finger and leaves a different word', () => {
    const names = [{ name: 'noiseIre' }, { name: 'vHold' }]
    expect(nearest('noiseIr', names)).toEqual(['noiseIre'])
    expect(nearest('noise-ire', names)).toEqual(['noiseIre'])
    expect(nearest('saturation', names)).toEqual([])
  })
})
