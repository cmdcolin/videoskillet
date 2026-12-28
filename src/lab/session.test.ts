import { describe, expect, test, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { asEngine, fakeEngine } from './fakeEngine'
import { Session } from './session'

import type { Editing } from './session'

const KEYER: Editing = {
  id: 'chromakey',
  owns: ['bKey*', 'bGenlock', 'cfbHold'],
}
const LOOP: Editing = { id: 'feedback', owns: ['cfb*', 'fb*'] }
const session = () => {
  const fake = fakeEngine()
  const s = new Session()
  s.attach(asEngine(fake))
  return { fake, s }
}

describe('the session', () => {
  test('an experiment writes only the controls it owns', () => {
    const { fake, s } = session()
    s.open(KEYER, 0)
    s.editorFor(KEYER).applyControls({ bKey: 1, fbMix: 0.8 })
    expect(fake.getControls().bKey).toBe(1)
    expect(fake.getControls().fbMix).toBe(DEFAULT_CONTROLS.fbMix)
  })

  test('a whole-board write leaves what a script set', () => {
    const { fake, s } = session()
    s.open(KEYER, 0)
    fake.applyControls({ fbMix: 0.8 })
    s.editorFor(KEYER).applyControls({ ...DEFAULT_CONTROLS, bKey: 1 })
    expect(fake.getControls().fbMix).toBe(0.8)
  })

  test('an experiment opens over a linked board and writes nothing while it mounts', () => {
    const { fake, s } = session()
    s.restore(KEYER.id, [], { ...DEFAULT_CONTROLS, bKeyHueDeg: 200 })
    s.open(KEYER, 0)
    expect(s.reopening(KEYER.id)).toBe(true)
    s.editorFor(KEYER).applyControls({ bKeyHueDeg: 241 })
    expect(fake.getControls().bKeyHueDeg).toBe(200)
    s.settle()
    s.editorFor(KEYER).applyControls({ bKeyHueDeg: 241 })
    expect(fake.getControls().bKeyHueDeg).toBe(241)
  })

  test('a linked board waits for the engine', () => {
    const fake = fakeEngine()
    const s = new Session()
    s.restore(LOOP.id, [], { ...DEFAULT_CONTROLS, fbMix: 0.8 })
    s.attach(asEngine(fake))
    expect(fake.getControls().fbMix).toBe(0.8)
  })

  test('a new retry opens an experiment from its settings', () => {
    const { fake, s } = session()
    s.restore(KEYER.id, [], { ...DEFAULT_CONTROLS, bKeyHueDeg: 200 })
    s.open(KEYER, 0)
    s.open(KEYER, 1)
    s.editorFor(KEYER).applyControls({ bKeyHueDeg: 241 })
    expect(fake.getControls().bKeyHueDeg).toBe(241)
  })

  test('an experiment that has left the screen writes nothing', () => {
    const { fake, s } = session()
    s.open(LOOP, 0)
    const old = s.editorFor(LOOP)
    s.startOver()
    old.applyControls({ fbMix: 0.8 })
    s.open(KEYER, 0)
    old.applyControls({ fbMix: 0.8 })
    old.setModSlots([{ id: 2, target: 'cfbGain' } as never])
    expect(fake.getControls()).toEqual(DEFAULT_CONTROLS)
    expect(fake.getModSlots()).toEqual([])
  })

  test('a hit fires its own experiment’s slot, beside a script’s', () => {
    const { fake, s } = session()
    fake.setModSlots([{ id: 2, target: 'bKeyHueDeg' } as never])
    s.open(LOOP, 0)
    s.editorFor(LOOP).setModSlots([{ id: 2, target: 'cfbGain' } as never])
    const ids = fake.getModSlots().map(slot => slot.id)
    expect(new Set(ids).size).toBe(2)
    s.editorFor(LOOP).fireMod(2)
    const [cfb] = fake.getModSlots().filter(m => m.target === 'cfbGain')
    expect(fake.fireMod).toHaveBeenCalledWith(cfb!.id, undefined)
  })

  const slot = (id: number, target: string, depth = 0.1) =>
    ({
      id,
      target,
      source: 'sine',
      rateHz: 1,
      depth,
      min: 0,
      max: 1,
    }) as never

  test('a script’s routing stays in when an experiment patches the bay', () => {
    const { fake, s } = session()
    s.open(LOOP, 0)
    s.editorFor(LOOP).setModSlots([slot(2, 'cfbGain')])
    fake.setModSlots([...fake.getModSlots(), slot(1, 'tintDeg')])
    s.editorFor(LOOP).setModSlots([slot(3, 'cfbMix')])
    expect(fake.getModSlots().map(m => m.target)).toEqual(['cfbMix', 'tintDeg'])
    expect(s.modsByExperiment()).toEqual([
      ['feedback', [slot(3, 'cfbMix')]],
      ['script', [slot(1, 'tintDeg')]],
    ])
  })

  test('a routing a script takes out or retunes leaves its experiment', () => {
    const { fake, s } = session()
    s.open(LOOP, 0)
    s.editorFor(LOOP).setModSlots([slot(2, 'cfbGain'), slot(3, 'cfbMix')])
    const heard = vi.fn()
    const bay = s.bayFor(LOOP.id)
    bay.onScript(heard)
    const [gain] = fake.getModSlots()
    fake.setModSlots([{ ...gain!, depth: 0.9 }])
    bay.levels()
    expect(heard).toHaveBeenCalledTimes(1)
    expect(s.editorFor(LOOP).getModSlots()).toEqual([])
    expect(bay.routings().map(r => [r.slot.depth, r.own, r.script])).toEqual([
      [0.9, undefined, true],
    ])
    bay.levels()
    expect(heard).toHaveBeenCalledTimes(1)
  })

  test('a script’s routings come back from the session’s link and go at start over', () => {
    const { fake, s } = session()
    s.restore(LOOP.id, [['script', [slot(1, 'tintDeg')]]], DEFAULT_CONTROLS)
    expect(fake.getModSlots().map(m => m.target)).toEqual(['tintDeg'])
    s.startOver()
    expect(fake.getModSlots()).toEqual([])
  })

  test('start over puts every control to stock and opens the experiment afresh', () => {
    const { fake, s } = session()
    s.open(KEYER, 0)
    s.editorFor(KEYER).applyControls({ bKey: 1 })
    s.settle()
    s.startOver()
    expect(fake.getControls().bKey).toBe(0)
    s.open(KEYER, 0)
    s.editorFor(KEYER).applyControls({ bKey: 1 })
    expect(fake.getControls().bKey).toBe(1)
  })
})
