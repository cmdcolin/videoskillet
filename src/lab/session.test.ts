import { describe, expect, test, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { asEngine, fakeEngine } from './fakeEngine'
import { Session } from './session'

import type { Editing } from './session'

const KEYER: Editing = {
  id: 'chromakey',
  owns: ['bKey*', 'bGenlock', 'cfbHold'],
  needs: { bGenlock: 1 },
}
const LOOP: Editing = { id: 'feedback', owns: ['cfb*', 'fb*'] }
const MIXER: Editing = {
  id: 'dirtymixer',
  owns: ['bGenlock', 'bGain'],
  needs: { bGenlock: 0 },
}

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

  test('a whole-board write leaves other experiments alone', () => {
    const { fake, s } = session()
    s.open(LOOP, 0)
    s.editorFor(LOOP).applyControls({ fbMix: 0.8 })
    s.open(KEYER, 0)
    s.editorFor(KEYER).applyControls({ ...DEFAULT_CONTROLS, bKey: 1 })
    expect(fake.getControls().fbMix).toBe(0.8)
  })

  test('an experiment opened again writes nothing while it mounts but what it needs', () => {
    const { fake, s } = session()
    s.open(KEYER, 0)
    s.editorFor(KEYER).applyControls({ bGenlock: 1, bKeyHueDeg: 200 })
    s.settle()
    s.open(MIXER, 0)
    s.editorFor(MIXER).applyControls({ bGenlock: 0 })
    s.settle()
    s.open(KEYER, 0)
    s.editorFor(KEYER).applyControls({ bKeyHueDeg: 241 })
    expect(fake.getControls().bGenlock).toBe(1)
    expect(fake.getControls().bKeyHueDeg).toBe(200)
    s.settle()
    s.editorFor(KEYER).applyControls({ bKeyHueDeg: 241 })
    expect(fake.getControls().bKeyHueDeg).toBe(241)
  })

  test('a new retry opens an experiment afresh', () => {
    const { fake, s } = session()
    s.open(KEYER, 0)
    s.settle()
    s.open(LOOP, 0)
    s.settle()
    s.open(KEYER, 1)
    s.editorFor(KEYER).applyControls({ bKeyHueDeg: 200 })
    expect(fake.getControls().bKeyHueDeg).toBe(200)
  })

  test('hits stay in their own experiment', () => {
    const { fake, s } = session()
    s.open(KEYER, 0)
    s.editorFor(KEYER).setModSlots([{ id: 2, target: 'bKeyHueDeg' } as never])
    s.open(LOOP, 0)
    s.editorFor(LOOP).setModSlots([{ id: 2, target: 'cfbGain' } as never])
    const ids = fake.getModSlots().map(slot => slot.id)
    expect(new Set(ids).size).toBe(2)
    s.editorFor(LOOP).fireMod(2)
    expect(fake.fireMod).toHaveBeenCalledWith(ids[1], undefined)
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
    s.restore([], [['script', [slot(1, 'tintDeg')]]])
    expect(fake.getModSlots().map(m => m.target)).toEqual(['tintDeg'])
    s.startOver()
    expect(fake.getModSlots()).toEqual([])
  })

  test('start over puts every control to stock and opens experiments afresh', () => {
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
