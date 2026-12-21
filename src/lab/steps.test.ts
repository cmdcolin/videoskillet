import { describe, expect, it } from 'vitest'

import {
  FIRST_PATTERN,
  patternCodec,
  stepsScore,
  withBar,
  withStep,
} from './steps'

describe('the step sequencer’s pattern', () => {
  it('writes the first pattern as four groups of hex digits', () => {
    expect(patternCodec.write(FIRST_PATTERN)).toBe('8888-0808-2222-5151')
  })

  it('reads back what it writes', () => {
    const edited = withStep(FIRST_PATTERN, 3, 15, false)
    expect(patternCodec.read(patternCodec.write(edited))).toEqual(edited)
  })

  it('refuses an address that is not four groups of four hex digits', () => {
    for (const text of ['', '8888-0808-2222', '8888-0808-2222-zzzz', 'x'])
      expect(patternCodec.read(text)).toBeNull()
  })

  it('repeats the bar’s kicks over the loop’s four bars', () => {
    const score = stepsScore(withBar(FIRST_PATTERN, 0, [0, 10]))
    expect(score.steps).toBe(64)
    expect(score.kick).toEqual([0, 10, 16, 26, 32, 42, 48, 58])
  })

  it('takes the clap as the backbeat, and the hat in a bar with no clap', () => {
    expect(stepsScore(FIRST_PATTERN).backbeat.slice(0, 2)).toEqual([4, 12])
    const noClap = withBar(FIRST_PATTERN, 1, [])
    expect(stepsScore(noClap).backbeat.slice(0, 4)).toEqual([2, 6, 10, 14])
  })
})

describe('the steps score’s hats and notes', () => {
  it('puts the hats where the hat row has steps', () => {
    expect(stepsScore(FIRST_PATTERN).hat.slice(0, 4)).toEqual([2, 6, 10, 14])
  })

  it('gives each acid step the acid line’s note and the rest no note', () => {
    const { notes } = stepsScore(withBar(FIRST_PATTERN, 3, [0, 2, 14]))
    expect(notes.slice(0, 4)).toEqual([0, null, 12, null])
    expect(notes[14]).toBe(15)
    expect(notes[16 + 2]).toBe(12)
  })
})
