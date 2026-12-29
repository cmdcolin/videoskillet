import { act, renderHook } from '@testing-library/react'
import { useSyncExternalStore } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { Listeners } from '../core/listeners'
import { Glide } from '../core/signal/glide'
import { DEFAULT_STAB } from './modSlots'
import { PRESET_BY_NAME, blendPresets } from './presets'
import { useMix } from './useMix'

import type { ControlKey, Controls } from '../core/controls'
import type { GlidePlan } from '../core/signal/glide'

// The engine's half of a morph, without a GPU: the live board, the settled one
// it publishes on every write and landing, and the real glide between them.
function fakeEngine() {
  let live: Controls = { ...DEFAULT_CONTROLS }
  let settled = live
  let now = 0
  const listeners = new Listeners()
  const glide = new Glide(new Set())
  const flights = new Listeners()
  const endGlide = () => {
    glide.stop()
    flights.emit()
  }
  const settle = () => {
    settled = { ...live }
    listeners.emit()
  }
  return {
    settledStore: { subscribe: listeners.subscribe, get: () => settled },
    getControls: () => ({ ...live }),
    writeControls: (next: Controls) => {
      endGlide()
      live = { ...next }
      settle()
    },
    setControl: (key: ControlKey, value: number) => {
      endGlide()
      live = { ...live, [key]: value }
      settle()
    },
    startGlide: (plan: GlidePlan) => {
      glide.start(live, plan, now)
      flights.emit()
    },
    subscribeGlide: flights.subscribe,
    getGlideTarget: () => glide.target,
    tick: (ms: number) => {
      now += ms
      const { done } = glide.apply(live, now)
      flights.emit()
      if (done) settle()
    },
  }
}

const mod = {
  slots: [],
  setSlots: vi.fn(),
  setRoutings: vi.fn(),
  master: 1,
  setMaster: vi.fn(),
  stab: DEFAULT_STAB,
  setStab: vi.fn(),
}

const mount = (morphSeconds: number) => {
  const eng = fakeEngine()
  const { result } = renderHook(() => {
    const heading = useSyncExternalStore(eng.subscribeGlide, eng.getGlideTarget)
    return useMix({
      ...eng,
      heading,
      morphSeconds,
      sourceBOn: false,
      rand: Math.random,
      mod,
    })
  })
  const run = (verb: () => void) => act(verb)
  const land = () => act(() => eng.tick(60_000))
  return { eng, mix: () => result.current, run, land }
}

const patchOf = (name: string) => PRESET_BY_NAME.get(name)!.patch

describe('useMix under a morph', () => {
  it('resets a view control from its row', () => {
    const { eng, mix, run, land } = mount(1)
    run(() => eng.setControl('crtZoom', 4))
    run(() => mix().resetControl('crtZoom'))
    land()
    expect(eng.getControls().crtZoom).toBe(DEFAULT_CONTROLS.crtZoom)
  })

  it('takes a zoom back on undo', () => {
    const { eng, mix, run, land } = mount(1)
    run(() => mix().snapshotForUndo())
    run(() => eng.setControl('crtZoom', 4))
    run(() => mix().undo())
    land()
    expect(eng.getControls().crtZoom).toBe(DEFAULT_CONTROLS.crtZoom)
  })

  it('lands the zoom of a preset that sets one', () => {
    const { eng, mix, run, land } = mount(1)
    const patch = patchOf('noseAgainstTheGlass')
    run(() => mix().applyPreset('noseAgainstTheGlass', patch))
    land()
    expect(eng.getControls().crtZoom).toBe(patch.crtZoom)
  })

  it('holds the zoom through a preset that does not set one', () => {
    const { eng, mix, run, land } = mount(1)
    run(() => eng.setControl('crtZoom', 4))
    run(() => mix().startMix())
    run(() => mix().applyPreset('bentDetailer', patchOf('bentDetailer')))
    expect(eng.getGlideTarget()?.crtZoom).toBe(4)
    land()
    expect(eng.getControls().crtZoom).toBe(4)
  })

  it('keeps a B gain someone dialled in under a preset', () => {
    const { eng, mix, run, land } = mount(0)
    run(() => eng.setControl('bGain', 0.4))
    run(() => mix().applyPreset('tornCircle', patchOf('tornCircle')))
    land()
    expect(eng.getControls().bGain).toBe(0.4)
  })

  it('keeps a hand edit under a preset applied without a press', () => {
    const { eng, mix, run, land } = mount(0)
    run(() => eng.setControl('hDetuneHz', 7))
    run(() => mix().applyPreset('bentDetailer', patchOf('bentDetailer')))
    land()
    expect(eng.getControls().hDetuneHz).toBe(7)
  })

  it('stacks a second preset clicked while the first is still arriving', () => {
    const { eng, mix, run, land } = mount(4)
    const click = (name: string) => {
      run(() => mix().startMix())
      run(() => mix().applyPreset(name, patchOf(name)))
    }
    click('bentDetailer')
    run(() => eng.tick(1000))
    click('noseAgainstTheGlass')
    land()
    const both = new Map([
      ['bentDetailer', 1],
      ['noseAgainstTheGlass', 1],
    ])
    expect(eng.getControls()).toEqual(blendPresets(DEFAULT_CONTROLS, both))
    expect(mix().weights).toEqual(both)
  })

  it('keeps a stack lit while another preset joins it', () => {
    const { eng, mix, run, land } = mount(4)
    run(() => mix().applyPreset('bentDetailer', patchOf('bentDetailer')))
    land()
    const vhs = patchOf('vhs')
    run(() => mix().applyPreset('vhs', vhs))
    const both = new Map([
      ['bentDetailer', 1],
      ['vhs', 1],
    ])
    expect(mix().weights).toEqual(both)
    run(() => eng.tick(1000))
    expect(mix().weights).toEqual(both)
    land()
    expect(mix().weights).toEqual(both)
  })

  it('empties the fills as soon as a nudge sets off, not when it lands', () => {
    const { mix, run, land } = mount(4)
    run(() => mix().applyPreset('bentDetailer', patchOf('bentDetailer')))
    land()
    run(() => mix().mutateLook())
    expect(mix().weights.size).toBe(0)
  })

  it('empties the fills when a hand stops the morph part-way', () => {
    const { eng, mix, run } = mount(4)
    run(() => mix().applyPreset('bentDetailer', patchOf('bentDetailer')))
    run(() => eng.tick(1000))
    run(() => eng.setControl('hDetuneHz', 7))
    expect(mix().weights.size).toBe(0)
  })
})

describe('undo and the preset it names', () => {
  const setup = () => {
    const h = mount(0)
    const click = (name: string) => {
      h.run(() => h.mix().startMix())
      h.run(() => h.mix().applyPreset(name, patchOf(name)))
    }
    return { ...h, click }
  }

  it('puts back the preset and its fill, and redo returns them', () => {
    const { mix, run, click } = setup()
    click('bentDetailer')
    click('noseAgainstTheGlass')
    run(() => mix().undo())
    expect(mix().lastPreset).toBe('bentDetailer')
    expect(mix().weights).toEqual(new Map([['bentDetailer', 1]]))
    run(() => mix().redo())
    expect(mix().lastPreset).toBe('noseAgainstTheGlass')
    expect(mix().weights.get('noseAgainstTheGlass')).toBe(1)
  })

  it('names the preset again after undoing a random nudge', () => {
    const { mix, run, click } = setup()
    click('bentDetailer')
    run(() => mix().mutateLook())
    expect(mix().lastPreset).toBeNull()
    run(() => mix().undo())
    expect(mix().lastPreset).toBe('bentDetailer')
    expect(mix().weights).toEqual(new Map([['bentDetailer', 1]]))
  })

  it('names nothing after undoing the first preset', () => {
    const { mix, run, click } = setup()
    click('bentDetailer')
    run(() => mix().undo())
    expect(mix().lastPreset).toBeNull()
    expect(mix().weights.size).toBe(0)
  })
})
