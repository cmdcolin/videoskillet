import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { switchOff, switchOn } from './power'

import type { Controls } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'

function fakeSet() {
  let controls: Controls = { ...DEFAULT_CONTROLS }
  let gun = 1
  const engine: Pick<Engine, 'applyControls' | 'getControls' | 'setGun'> = {
    applyControls: patch => {
      controls = { ...controls, ...patch }
      return { applied: [], clamped: [], rejected: [], unknown: [] }
    },
    getControls: () => controls,
    setGun: level => {
      gun = level
    },
  }
  return { engine: engine as Engine, controls: () => controls, gun: () => gun }
}

const stop = (stops: (() => void)[]) => {
  for (const s of stops) s()
}

describe('lab power', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('requestAnimationFrame', (step: FrameRequestCallback) =>
      setTimeout(() => step(performance.now()), 16),
    )
    vi.stubGlobal('cancelAnimationFrame', clearTimeout)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('cuts the gun completely, and restores it when cancelled', () => {
    const set = fakeSet()
    const stops = switchOff(set.engine)
    vi.advanceTimersByTime(2000)
    expect(set.gun()).toBe(0)
    stop(stops)
    expect(set.gun()).toBe(1)
  })

  it('lands on the full picture when a warm-up is interrupted', () => {
    const set = fakeSet()
    const stops = switchOn(set.engine, { vSize: 1, crtCutoff: 0 })
    vi.advanceTimersByTime(100)
    stop(stops)
    expect(set.controls()).toMatchObject({ vSize: 1, crtCutoff: 0 })
  })
})
