// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest'

import { labVerbs } from './agentApi'
import { checkStory } from './checkStory'
import { asEngine, fakeEngine } from './fakeEngine'
import { labApi } from './labApi'

import type { ModSlot } from '../core/controls'
import type { PinsApi } from './labApi'

const pin: ModSlot = {
  id: 2147,
  target: 'hvSagUs',
  source: 'hit',
  rateHz: 1,
  depth: 0.27,
  min: -100,
  max: 100,
}

afterEach(() => {
  labApi.pins = undefined
})

describe('the lab verbs a script shares with the app', () => {
  it('clamps what it sets, says so, and takes it back', async () => {
    const engine = fakeEngine()
    const lab = labVerbs(asEngine(engine), () => null)
    const was = engine.getControls().noiseIre
    const { clamped, unknown, problems } = await lab.set({
      noiseIre: 900,
      tapeNoise: 1,
    })
    expect(clamped).toEqual(['noiseIre'])
    expect(unknown).toEqual(['tapeNoise'])
    expect(problems).toHaveLength(2)
    expect(engine.getControls().noiseIre).toBe(150)
    expect((await lab.undo()).undone).toBe(true)
    expect(engine.getControls().noiseIre).toBe(was)
    expect((await lab.undo()).undone).toBe(false)
  })

  it('takes nothing back from an experiment that has been left', async () => {
    location.hash = '#story=feedback'
    const engine = fakeEngine()
    const lab = labVerbs(asEngine(engine), () => null)
    await lab.set({ noiseIre: 40 })
    location.hash = '#story=vhs'
    expect((await lab.state()).canUndo).toBe(false)
    expect((await lab.undo()).undone).toBe(false)
    expect(engine.getControls().noiseIre).toBe(40)
    location.hash = ''
  })

  it('adds a routing beside the pins and pulls only that one back', async () => {
    const engine = fakeEngine()
    engine.setModSlots([pin])
    const lab = labVerbs(asEngine(engine), () => 'Fast techno')
    await lab.route({ tintDeg: { source: 'sine', depth: 0.1 } })
    const added = engine.getModSlots().find(s => s.target === 'tintDeg')
    expect(added?.id).toBeLessThan(1000)
    expect(added).toMatchObject({ min: -180, max: 180 })
    expect(engine.getModSlots()).toContain(pin)
    await lab.undo()
    expect(engine.getModSlots()).toEqual([pin])
  })

  it('puts back a pin that a route pulled', async () => {
    const engine = fakeEngine()
    engine.setModSlots([pin])
    let pins = ['kick-sag']
    labApi.pins = {
      describe: () => ({
        sources: [],
        knobs: [],
        pins,
        rates: {},
        depth: 1,
        rig: null,
        scene: null,
      }),
      set: next => {
        pins = [...next]
      },
    } as Partial<PinsApi> as PinsApi
    const lab = labVerbs(asEngine(engine), () => null)
    await lab.route({ hvSagUs: null })
    expect(engine.getModSlots()).toEqual([])
    // The board hears its pin leave the bay.
    pins = []
    await lab.undo()
    expect(pins).toEqual(['kick-sag'])
  })

  it('says a kick rests while nothing plays', async () => {
    const engine = fakeEngine()
    const patch = { tbStickNs: { source: 'hit', depth: 0.5 } }
    const quiet = await labVerbs(asEngine(engine), () => null).route(patch)
    expect(quiet.problems[0]).toContain('No sound')
    const loud = await labVerbs(asEngine(engine), () => 'Song').route(patch)
    expect(loud.problems).toEqual([])
  })
})

describe('a link to an experiment', () => {
  const known = [
    { id: 'feedback', name: 'Video feedback' },
    { id: 'pinmatrix', name: 'Pin matrix' },
  ]

  it('refuses one that does not exist and names the nearest', () => {
    expect(() => checkStory('#story=pin-matrix', known)).toThrow(
      'Nearest: pinmatrix',
    )
  })

  it('takes a real one, an old name, and a link that names none', () => {
    for (const link of [
      '#story=pinmatrix&depth=1',
      '#story=loop',
      '#depth=0.6',
    ])
      expect(() => checkStory(link, known)).not.toThrow()
  })
})
