import { describe, expect, test } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { engineCode } from './engineCode'

import type { EngineState } from './engineCode'

const state: EngineState = {
  controls: DEFAULT_CONTROLS,
  caption: '',
  tvDisplay: { corner: '', line: '' },
  modSlots: [],
  source: 'video',
}

describe('the engine code a lab story shows', () => {
  test('lists only the controls moved off their defaults', () => {
    const code = engineCode({
      ...state,
      controls: { ...DEFAULT_CONTROLS, hDetuneHz: 120.000001, ghostGain: 0.4 },
    })
    expect(code).toContain('const engine = await Engine.create(canvas)')
    expect(code).toContain('engine.applyControls({')
    expect(code).toContain('  hDetuneHz: 120,')
    expect(code).toContain('  ghostGain: 0.4,')
    expect(code).not.toContain('vFreqHz')
  })

  test('leaves out the calls that would set nothing', () => {
    const code = engineCode(state)
    expect(code).toContain('engine.setVideoSource(video)')
    expect(code).not.toContain('applyControls')
    expect(code).not.toContain('setModSlots')
    expect(code).not.toContain('setCaption')
  })

  test('quotes captions and writes modulation as literals', () => {
    const code = engineCode({
      ...state,
      source: 'image',
      caption: "IT'S\nLIVE",
      modSlots: [
        {
          id: 2,
          target: 'ycDelayNs',
          source: 'lorenz',
          rateHz: 0.2,
          depth: 0.1,
          min: -3360,
          max: 3360,
        },
      ],
    })
    expect(code).toContain("engine.setCaption('IT\\'S\\nLIVE')")
    expect(code).toContain(
      "{ id: 2, target: 'ycDelayNs', source: 'lorenz', rateHz: 0.2, depth: 0.1, min: -3360, max: 3360 },",
    )
    expect(code).toContain('engine.setImageSource(bitmap')
  })
})
