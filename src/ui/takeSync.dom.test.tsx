import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { AudioState } from '../core/signal/audiostate'
import {
  FakeAudioContext,
  FakeNode,
  delayBetween,
  fakeStream,
} from './fakeAudio'
import { startAudio } from './recordAudio'
import { audioClock } from './takeClock'

vi.mock('./tap.worklet.js?url', () => ({ default: 'tap.js' }))

const RATE = 48000
const FPS = 60
const LATENCY = 0.05

const stamps: number[] = []
const taps: TapNode[] = []

class TapNode extends FakeNode {
  readonly port = Object.assign(new EventTarget(), {
    start: () => {},
    postMessage: () => {},
  })
  constructor() {
    super()
    taps.push(this)
  }
}

beforeEach(() => {
  stamps.length = 0
  taps.length = 0
  FakeAudioContext.made = []
  vi.stubGlobal('AudioContext', FakeAudioContext)
  vi.stubGlobal('AudioWorkletNode', TapNode)
  vi.stubGlobal(
    'AudioData',
    class {
      timestamp: number
      constructor(init: { timestamp: number }) {
        this.timestamp = init.timestamp
      }
      close = () => {}
    },
  )
  vi.stubGlobal(
    'AudioEncoder',
    class {
      static isConfigSupported = () => Promise.resolve({ supported: true })
      state = 'unconfigured'
      configure() {
        this.state = 'configured'
      }
      encode(d: { timestamp: number }) {
        stamps.push(d.timestamp)
      }
      flush() {
        return Promise.resolve()
      }
      close = () => {}
    },
  )
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: () => Promise.resolve(fakeStream().stream) },
  })
})
afterEach(() => vi.unstubAllGlobals())

// A take with the mic and a clip both on, placed the way `place` in record.ts
// places it. For each source: how far after the frame that reacted to a sound
// the sound lands in the file, in seconds.
const offsets = async () => {
  const state = new AudioState()
  await state.enableMic()
  state.routeMedia([document.createElement('audio')], { dry: 1, reverb: 0 })
  const ctx = FakeAudioContext.made[0]!
  ctx.outputLatency = 0.04
  ctx.baseLatency = 0.01
  let wall = 10_000
  const advance = (ms: number) => {
    wall += ms
    ctx.currentTime = wall / 1000 + 5
  }
  advance(0)

  const tap = state.recorded()
  const sound = tap === null ? null : await startAudio(tap, 2)
  const clock = audioClock(ctx, () => wall)
  for (let i = 0; i < 50; i++) {
    advance(2)
    clock.sample()
  }
  const origin = clock.at(wall)
  sound?.origin(Math.round(origin * RATE))

  advance(1000)
  const reacted = Math.round((clock.at(wall) - origin) * FPS) / FPS
  const tapNode = taps[0]
  const landed = (src: FakeNode | undefined) => {
    const delay =
      src === undefined || tapNode === undefined
        ? null
        : delayBetween(src, tapNode)
    const at = Math.round((ctx.currentTime + (delay ?? Infinity)) * RATE)
    tapNode?.port.dispatchEvent(
      Object.assign(new Event('message'), {
        data: { pcm: new Float32Array(256), frames: 128, at, last: false },
      }),
    )
    return (stamps.at(-1) ?? NaN) / 1e6 - reacted
  }
  return {
    mic: landed(ctx.streamSources[0]),
    clip: landed(ctx.elementSources[0]),
  }
}

test('a mic sound lands with the frame that reacted to it', async () => {
  const { mic } = await offsets()
  expect(Math.abs(mic)).toBeLessThan(0.5 / FPS + 0.001)
})

test('a clip sound lands one output latency after its frame, as the room heard it', async () => {
  const { clip } = await offsets()
  expect(Math.abs(clip - LATENCY)).toBeLessThan(0.5 / FPS + 0.001)
})

test('a mic sound with a beat goes back to the frame struck ahead of it', async () => {
  const state = new AudioState()
  state.learnBeat(() =>
    Promise.resolve({
      bpm: 120,
      steps: 128,
      kick: Array.from({ length: 32 }, (_, n) => n * 4),
    }),
  )
  await state.enableMic()
  const ctx = FakeAudioContext.made[0]!
  const showing = { seenIn: 0.03, upFor: 1 / FPS }
  expect(state.recorded()?.behind).toBe(0)
  for (let i = 0; i < 16 * FPS; i++) {
    ctx.currentTime = i / FPS
    state.hear(showing)
    await Promise.resolve()
  }
  const tap = state.recorded()!
  expect(tap.behind).toBeGreaterThan(showing.seenIn)

  const sound = await startAudio(tap, 2)
  sound?.origin(10 * RATE)
  const at = Math.round((10 + tap.behind + 0.5) * RATE)
  taps[0]?.port.dispatchEvent(
    Object.assign(new Event('message'), {
      data: { pcm: new Float32Array(256), frames: 128, at, last: false },
    }),
  )
  expect(stamps.at(-1)! / 1e6).toBeCloseTo(0.5, 3)
})
