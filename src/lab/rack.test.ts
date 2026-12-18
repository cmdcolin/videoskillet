import { describe, expect, test, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { Rack } from './rack'

import type { Controls, ModSlot } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'

const engineStub = () => {
  let board: Controls = { ...DEFAULT_CONTROLS }
  let slots: readonly ModSlot[] = []
  return {
    applyControls: (patch: Partial<Controls>) => {
      board = { ...board, ...patch }
    },
    getControls: () => board,
    setModSlots: (next: ModSlot[]) => {
      slots = next
    },
    getModSlots: () => slots,
  } as unknown as Engine
}

const slot = (target: ModSlot['target']) =>
  ({ target, depth: 1, min: 0, max: 1 }) as ModSlot

describe('the rack', () => {
  test('lays a second experiment over the first', () => {
    const engine = engineStub()
    const rack = new Rack(engine)
    rack.engineFor('chromakey').applyControls({ bKey: 1, bKeyFill: 2 })
    rack.bringUp('feedback')
    rack.engineFor('feedback').applyControls({ fbMix: 0.8 })
    expect(engine.getControls()).toMatchObject({
      bKey: 1,
      bKeyFill: 2,
      fbMix: 0.8,
    })
  })

  test('hands a family to the experiment that wrote it last', () => {
    const engine = engineStub()
    const rack = new Rack(engine)
    rack.engineFor('chromakey').applyControls({ cfbHold: 29 })
    rack.bringUp('feedback')
    rack.engineFor('feedback').applyControls({ cfbGain: 1.2 })
    expect(engine.getControls()).toMatchObject({
      cfbHold: DEFAULT_CONTROLS.cfbHold,
      cfbGain: 1.2,
    })
    rack.bringUp('chromakey')
    expect(engine.getControls()).toMatchObject({
      cfbHold: 29,
      cfbGain: DEFAULT_CONTROLS.cfbGain,
    })
  })

  test('leaves a control set back to its default to the experiments under it', () => {
    const engine = engineStub()
    const rack = new Rack(engine)
    rack.engineFor('feedback').applyControls({ fbMix: 0.8 })
    rack.bringUp('chromakey')
    rack.engineFor('chromakey').applyControls({ ...DEFAULT_CONTROLS, bKey: 1 })
    expect(engine.getControls().fbMix).toBe(0.8)
  })

  test('shows each experiment its own controls', () => {
    const engine = engineStub()
    const rack = new Rack(engine)
    rack.engineFor('feedback').applyControls({ fbMix: 0.8 })
    rack.bringUp('chromakey')
    const keyer = rack.engineFor('chromakey')
    keyer.applyControls({ bKey: 1 })
    expect(keyer.getControls().fbMix).toBe(DEFAULT_CONTROLS.fbMix)
    expect(keyer.getControls().bKey).toBe(1)
  })

  test('takes an experiment out with its controls and modulation', () => {
    const engine = engineStub()
    const rack = new Rack(engine)
    rack.engineFor('feedback').applyControls({ fbMix: 0.8 })
    rack.engineFor('feedback').setModSlots([slot('fbMix')])
    rack.bringUp('chromakey')
    rack.engineFor('chromakey').setModSlots([slot('bKeyHueDeg')])
    expect(engine.getModSlots().map(s => s.target)).toEqual([
      'fbMix',
      'bKeyHueDeg',
    ])
    rack.drop('feedback')
    expect(engine.getControls().fbMix).toBe(DEFAULT_CONTROLS.fbMix)
    expect(engine.getModSlots().map(s => s.target)).toEqual(['bKeyHueDeg'])
  })

  test('passes everything else straight to the engine', () => {
    const retakeFreeze = vi.fn()
    const engine = { retakeFreeze } as unknown as Engine
    new Rack(engine).engineFor('chromakey').retakeFreeze()
    expect(retakeFreeze).toHaveBeenCalledOnce()
  })
})
