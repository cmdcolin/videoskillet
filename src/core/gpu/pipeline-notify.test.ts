import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../controls'
import { Listeners } from '../listeners'
import { Engine } from './pipeline'

interface Rig {
  controls: typeof DEFAULT_CONTROLS
  emitControls: () => void
  snapshot: typeof DEFAULT_CONTROLS
}

const frames = new Map<number, () => void>()

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  frames.clear()
  let next = 0
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => {
    frames.set(++next, cb)
    return next
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function rig() {
  const heard: number[] = []
  const controlListeners = new Listeners()
  const engine = Object.assign(Object.create(Engine.prototype) as object, {
    controls: { ...DEFAULT_CONTROLS },
    notifyFrame: 0,
    notifyMissed: false,
    controlListeners,
    settledListeners: new Listeners(),
  }) as unknown as Rig
  controlListeners.subscribe(() => heard.push(engine.snapshot.bGain))
  const write = (v: number) => {
    engine.controls.bGain = v
    engine.emitControls()
  }
  return { write, heard }
}

it('tells the panel the last value when animation frames have stopped', () => {
  const { write, heard } = rig()
  write(0.1)
  write(0.2)
  write(0.3)
  expect(heard).toEqual([0.1])
  vi.advanceTimersByTime(150)
  expect(heard).toEqual([0.1, 0.3])
  vi.advanceTimersByTime(1000)
  expect(heard).toEqual([0.1, 0.3])
})

it('tells the panel once a frame while frames arrive', () => {
  const { write, heard } = rig()
  write(0.1)
  write(0.2)
  for (const cb of frames.values()) cb()
  expect(heard).toEqual([0.1, 0.2])
})
