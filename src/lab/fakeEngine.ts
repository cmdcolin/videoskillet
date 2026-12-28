import { vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'

import type { Controls, ModSlot } from '../core/controls'
import type { Rewind } from '../core/gpu/framering'
import type { Engine } from '../core/gpu/pipeline'
import type { FaultPlan } from '../core/signal/fault'
import type { StabPlan } from '../core/signal/stab'
import type { Bay, StoryProps } from './story'

// As much of an audio context as bender is built in.
export const fakeContext = () => ({
  sampleRate: 48_000,
  audioWorklet: { addModule: () => Promise.resolve() },
  createGain: vi.fn(() => ({
    gain: { value: 1, setTargetAtTime: vi.fn() },
    context: { currentTime: 0 },
  })),
})

export const fakeAudio = () => ({
  level: 0,
  hit: 0,
  routeMedia: vi.fn<(els: HTMLMediaElement[], room: unknown) => void>(),
  releaseMedia: vi.fn<(el: HTMLMediaElement) => void>(),
  setVolume: vi.fn<(level: number) => void>(),
  enableMic: vi.fn<
    (deviceId: string | null, onEnded?: () => void) => Promise<string | null>
  >(() => Promise.resolve('')),
  learnBeat: vi.fn(),
  holdDetector: vi.fn(),
  strike: vi.fn<(level?: number) => void>(),
  strikeByHand: vi.fn<() => void>(),
  context: vi.fn(),
  playNode: vi.fn(() => () => {}),
  nodeTime: (): number | null => null,
  onFrame: (cue: () => void) => {
    let frame = requestAnimationFrame(function draw() {
      frame = requestAnimationFrame(draw)
      cue()
    })
    return () => cancelAnimationFrame(frame)
  },
  heardAt: (el: HTMLMediaElement) => el.currentTime,
  disconnect: vi.fn(),
  close: vi.fn(),
})

export const fakeEngine = (audioState = fakeAudio()) => {
  let controls: Controls = { ...DEFAULT_CONTROLS }
  let slots: ModSlot[] = []
  let gun = 1
  let caption = ''
  let display = { corner: '', line: '' }
  const heard = new Set<() => void>()
  return {
    subscribeControls: (fn: () => void) => {
      heard.add(fn)
      return () => {
        heard.delete(fn)
      }
    },
    audioState,
    onDeviceLost: (_message: string) => {},
    onHang: () => {},
    onFrozen: () => {},
    stopFault: null,
    gpuConfirmed: true,
    sourceBOn: false,
    soundOutOn: false,
    applyControls: vi.fn((patch: Partial<Controls>) => {
      controls = { ...controls, ...patch }
      for (const fn of heard) fn()
    }),
    getControls: () => controls,
    getStats: () => ({ fps: 60, lock: 1 }),
    setModSlots: vi.fn((next: ModSlot[]) => {
      slots = next
    }),
    getModSlots: () => slots,
    readModLive: () => ({ slots, values: slots.map(() => 0) }),
    setStab: vi.fn<(plan: StabPlan) => void>(),
    startFault: vi.fn((_plan: FaultPlan) => () => {}),
    frameNo: () => 2,
    fireMod: vi.fn<(id?: number, level?: number) => void>(),
    armRewind: vi.fn(),
    rewind: vi.fn<(r: Rewind) => void>(),
    playShot: vi.fn(),
    retakeFreeze: vi.fn(),
    demagnetise: vi.fn(),
    setGun: vi.fn((level: number) => {
      gun = level
    }),
    gun: () => gun,
    setDbgView: () => {},
    getDbgView: () => 0,
    setCaption: (text: string) => {
      caption = text
    },
    getCaption: () => caption,
    setPage: vi.fn<(text: string) => void>(),
    sendCaption: () => {},
    setTvDisplay: (next: { corner: string; line: string }) => {
      display = next
    },
    getTvDisplay: () => display,
    setSourceBEnabled: () => {},
    setSoundOut: () => {},
    setVideoSource: vi.fn(),
    setVideoSourceB: vi.fn<(el: HTMLVideoElement | null) => void>(),
    setImageSourceB: vi.fn<(source: OffscreenCanvas) => void>(),
    setImageSource: vi.fn(),
    setImagePixels:
      vi.fn<(rgba: Uint8Array, wide: number, high: number) => void>(),
    setNoiseSource: vi.fn<(kind: number) => void>(),
    setNoiseSourceB: vi.fn<(kind: number) => void>(),
    destroy: vi.fn(),
  }
}

export type FakeEngine = ReturnType<typeof fakeEngine>

export const asEngine = (fake: FakeEngine) =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the fake carries only the members the lab calls
  fake as unknown as Engine

const NOTHING_IN = [] as const

// A bay with nothing in it, for the experiments that never look at one.
const emptyBay: Bay = {
  subscribe: () => () => {},
  onScript: () => () => {},
  routings: () => NOTHING_IN,
  levels: () => new Map(),
  fire: () => {},
  pull: () => {},
  pullScript: () => {},
}

export const storyProps = (
  fake: FakeEngine,
  overrides: Partial<StoryProps> = {},
): StoryProps => ({
  engine: asEngine(fake),
  bay: emptyBay,
  showPicture: () => {},
  channel: 4,
  ears: { left: 0, right: 0 },
  on: true,
  onWhack: () => () => {},
  onSoundFile: () => () => {},
  ...overrides,
})
