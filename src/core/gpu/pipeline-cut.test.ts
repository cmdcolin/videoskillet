import { expect, it } from 'vitest'

import { DEFAULT_CONTROLS } from '../controls'
import { Fault } from '../signal/fault'
import { Engine } from './pipeline'
import { Overlay } from './savedBoard'

import type { ControlKey, Controls } from '../controls'
import type { FaultPlan } from '../signal/fault'

interface Rig {
  startFault: (plan: FaultPlan) => () => void
  render: (time: number) => boolean
}

// `render` over its real layers, with the GPU and the panel stubbed out.
function rig(layer: 'mod' | 'stab') {
  const controls: Controls = { ...DEFAULT_CONTROLS }
  const overlay = () => new Overlay(controls, new Set<ControlKey>(), () => {})
  const drawn: number[] = []
  const bay = overlay()
  const engine: Rig = Object.assign(Object.create(Engine.prototype) as object, {
    controls,
    fault: new Fault(),
    faultLayer: overlay(),
    stabLayer: overlay(),
    stabBoard: DEFAULT_CONTROLS,
    stabGate: { step: () => ({ far: layer === 'stab', changed: false }) },
    now: () => 0,
    glass: { tick: () => {}, draw: () => 0 },
    audioState: { hear: () => {} },
    servo: { kick: () => {} },
    lockPhase: 0,
    simAcc: 0,
    virtualFps: 60,
    advanceGlide: () => {},
    applyShot: () => () => {},
    applyClip: () => () => {},
    renderFrame: () => drawn.push(controls.bGain),
    applyMod: () => {
      if (layer !== 'mod') return () => {}
      bay.begin()
      bay.write('bGain', controls.bGain + 0.1)
      return bay.seal()
    },
  }) as unknown as Rig
  return { engine, controls, drawn }
}

it.each(['mod', 'stab'] as const)(
  'keeps the board a cut lands while a %s layer holds the same control',
  layer => {
    const { engine, controls, drawn } = rig(layer)
    controls.frameLock = 0
    controls.bGain = 0.2
    engine.startFault({
      frames: 3,
      cut: 0.5,
      peak: {},
      onCut: () => {
        controls.bGain = 0.7
      },
    })
    for (let i = 0; i < 4; i++) engine.render(i * 16)
    expect(drawn).toHaveLength(4)
    expect(controls.bGain).toBeCloseTo(0.7)
  },
)
