// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { FrameSink } from '../core/gpu/frameread'
import type { Recorder } from './record'
import type { TakeNote } from './takeLog'

const log = vi.hoisted(() => ({
  noteTake: vi.fn<(note: TakeNote) => void>(),
  clearTake: vi.fn(),
  reportLostTake: vi.fn(),
  reportTakeFailed: vi.fn(),
  reportTakeRescued: vi.fn<(note: TakeNote) => void>(),
  reportTakeRetried: vi.fn<(note: TakeNote, message: string) => void>(),
  takeLive: vi.fn(() => Promise.resolve(false)),
}))
vi.mock('./takeLog', () => log)
const oldSafari = vi.hoisted(() => ({ current: false }))

vi.mock('./takeSink', () => ({
  sweepTakes: () => Promise.resolve(0),
  brokenStream: () => oldSafari.current,
}))

const recorder = vi.hoisted(() => ({
  current: null as Recorder | null,
  from: [] as unknown[],
}))
vi.mock('./record', () => ({
  isSupported: () => true,
  isStep: (s: unknown) => s === '' || s === 'memory',
  startRecording: (spec: { from?: unknown }) => {
    recorder.from.push(spec.from)
    return Promise.resolve(recorder.current)
  },
}))

import { lowStorageMessage, useCapture } from './useCapture'

function fakeRecorder() {
  let frames = 0
  let encoded = 0
  let placed = 0
  const rec: Recorder = {
    codec: 'avc1.640032',
    hardware: false,
    clock: 'audio',
    frame: () => {
      frames++
      encoded++
    },
    place: frame => {
      placed++
      encoded++
      frames++
      frame.close()
    },
    full: () => false,
    secondsLeft: () => 600,
    busy: () => false,
    hold: () => {
      frames++
    },
    finish: () => Promise.resolve(new Blob()),
    abort: () => {},
    frames: () => frames,
    placed: () => placed,
    held: () => 0,
    deepest: () => 0,
    encoded: () => encoded,
    chunks: () => encoded,
    bytes: () => 0,
    streamed: () => true,
    coded: () => '',
    configs: () => 0,
    error: () => '',
    errorName: () => '',
    start: '',
    step: () => '',
    fallback: () => null,
  }
  return rec
}

// An engine that renders a frame per refresh and, when `feeds`, hands each to
// the take.
// `throws` makes each render fail before it counts the frame, as a render
// that throws under the loop does.
function fakeEngine(feeds: boolean, attachFails = false, throws = false) {
  let frame = 0
  let errors = 0
  let sink: FrameSink | null = null
  return {
    setFrameSink: vi.fn((next: FrameSink | null) => {
      if (attachFails && next !== null) throw new Error('usage refused')
      sink = next
    }),
    frameNo: () => frame,
    getStats: () => ({ fps: 59.7, lock: 1 }),
    isDestroyed: false,
    renderHealth: () => ({
      running: true,
      refreshes: frame + errors,
      throttled: false,
      errors,
      error: errors === 0 ? '' : 'getCurrentTexture refused',
    }),
    render: () => {
      if (throws) {
        errors++
      } else {
        frame++
        if (feeds && sink !== null)
          sink.frame(
            new VideoFrame(new Uint8Array(4), {
              format: 'RGBX',
              codedWidth: 1,
              codedHeight: 1,
              timestamp: 0,
            }),
            0,
          )
      }
    },
  }
}

const canvas = () => {
  const c = document.createElement('canvas')
  c.width = 640
  c.height = 360
  return c
}

const take = (engine: () => ReturnType<typeof fakeEngine> | null) =>
  renderHook(() =>
    useCapture({ current: canvas() }, 'test', () => {}, undefined, {
      engine,
    }),
  )

// Advance by whole refreshes, rendering the engine on each.
const refreshes = async (
  n: number,
  engine: ReturnType<typeof fakeEngine> | null = null,
) => {
  for (let i = 0; i < n; i++) {
    engine?.render()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(16)
    })
  }
}

const start = async (result: { current: { toggleRecord: () => void } }) => {
  await act(async () => {
    result.current.toggleRecord()
    await Promise.resolve()
  })
}

describe('useCapture, a live take', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: [
        'setTimeout',
        'clearTimeout',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'performance',
      ],
    })
    vi.stubGlobal(
      'VideoFrame',
      class {
        closed = false
        close() {
          this.closed = true
        }
      },
    )
    recorder.current = fakeRecorder()
    for (const f of Object.values(log)) f.mockClear()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const rescued = () => log.reportTakeRescued.mock.calls[0]?.[0]

  it('keeps reading the engine while it delivers', async () => {
    const engine = fakeEngine(true)
    const { result } = take(() => engine)
    await start(result)
    await refreshes(90, engine)
    expect(log.reportTakeRescued).not.toHaveBeenCalled()
    expect(recorder.current?.placed()).toBeGreaterThan(80)
  })

  it('reads the canvas when an attached engine sends nothing', async () => {
    const engine = fakeEngine(false)
    const { result } = take(() => engine)
    await start(result)
    await refreshes(90, engine)
    expect(rescued()).toMatchObject({
      readback: 'canvas',
      attached: 1,
      placed: 0,
    })
    expect(rescued()?.rendered).toBeGreaterThan(50)
    expect(rescued()).toMatchObject({
      engineFps: 60,
      engineFrame: 0,
      loop: 'running',
      throttled: false,
      renderErrors: 0,
    })
    expect(rescued()?.refreshes).toBeGreaterThan(50)
    expect(rescued()?.renderError).toBeUndefined()
    expect(engine.setFrameSink).toHaveBeenLastCalledWith(
      null,
      expect.anything(),
    )
    expect(recorder.current?.encoded()).toBeGreaterThan(0)
  })

  it('says when the engine rendered nothing because its renders threw', async () => {
    const engine = fakeEngine(true, false, true)
    const { result } = take(() => engine)
    await start(result)
    await refreshes(90, engine)
    expect(rescued()).toMatchObject({
      readback: 'canvas',
      attached: 1,
      rendered: 0,
      placed: 0,
      renderError: 'getCurrentTexture refused',
    })
    expect(rescued()?.renderErrors).toBeGreaterThan(50)
  })

  it('starts no take of an engine already destroyed', async () => {
    const engine = { ...fakeEngine(false), isDestroyed: true }
    const { result } = take(() => engine)
    await start(result)
    await refreshes(90)
    expect(result.current.recording).toBe(false)
    expect(log.reportTakeRescued).not.toHaveBeenCalled()
  })

  it('says when the engine it attached to was destroyed since', async () => {
    const engine = { ...fakeEngine(false), isDestroyed: false }
    const { result } = take(() => engine)
    await start(result)
    engine.isDestroyed = true
    await refreshes(90)
    expect(rescued()).toMatchObject({
      attached: 1,
      rendered: 0,
      engineFrame: 0,
      loop: 'destroyed',
      refreshes: 0,
    })
  })

  it('starts no take and saves no still before the engine is built', async () => {
    const said = vi.fn()
    const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob')
    const { result } = renderHook(() =>
      useCapture({ current: canvas() }, 'test', said, undefined, {
        engine: () => null,
      }),
    )
    await start(result)
    act(() => result.current.grabStill())
    await refreshes(90)
    expect(result.current.recording).toBe(false)
    expect(toBlob).not.toHaveBeenCalled()
    expect(log.reportTakeRescued).not.toHaveBeenCalled()
    expect(said.mock.calls).toEqual([
      ['could not start recording: the picture has not started yet'],
      ['could not save a still: the picture has not started yet'],
    ])
    toBlob.mockRestore()
  })

  it('reads the canvas at once, and keeps pumping, when attaching throws', async () => {
    const engine = fakeEngine(true, true)
    const { result } = take(() => engine)
    await start(result)
    expect(rescued()).toMatchObject({
      readback: 'canvas',
      attached: 0,
      readError: 'attach: usage refused',
    })
    await refreshes(30, engine)
    expect(recorder.current?.encoded()).toBeGreaterThan(20)
    expect(result.current.recording).toBe(true)
  })
  it('carries on from the frames it has when a replacement engine will not attach', async () => {
    const first = fakeEngine(true)
    const second = fakeEngine(true, true)
    let current = first
    const { result } = take(() => current)
    await start(result)
    await refreshes(60, first)
    const before = recorder.current?.encoded() ?? 0
    current = second
    await refreshes(10, second)
    expect(rescued()).toMatchObject({
      readback: 'canvas',
      attached: 1,
      readError: 'attach: usage refused',
    })
    expect((recorder.current?.encoded() ?? 0) - before).toBeGreaterThan(5)
  })
})

describe('useCapture, a take whose encoder fell back', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
    })
    localStorage.clear()
    recorder.from.length = 0
    for (const f of Object.values(log)) f.mockClear()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const fellBack = (): Recorder => ({
    ...fakeRecorder(),
    step: () => 'memory',
    fallback: () => ({
      step: 'memory',
      error: 'OperationError: Encoding error.',
      frames: 40,
      held: 12,
      chunks: 25,
    }),
  })

  const recordOnce = async () => {
    const { result, unmount } = renderHook(() =>
      useCapture({ current: canvas() }, 'test', () => {}, undefined, {
        clock: true,
      }),
    )
    await start(result)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100)
    })
    await act(async () => {
      result.current.toggleRecord()
      await vi.advanceTimersByTimeAsync(0)
    })
    unmount()
  }

  it('reports where the first encoder failed', async () => {
    recorder.current = fellBack()
    await recordOnce()
    expect(log.reportTakeRetried.mock.calls[0]?.[0]).toMatchObject({
      fallback: 'memory',
      failedFrames: 40,
      failedHeld: 12,
      failedChunks: 25,
    })
  })

  it('starts the next take at the setting the last one saved at', async () => {
    recorder.current = fellBack()
    await recordOnce()
    recorder.current = fakeRecorder()
    await recordOnce()
    expect(recorder.from).toEqual(['', 'memory'])
  })

  it('tries the first setting again after the browser updates', async () => {
    recorder.current = fellBack()
    await recordOnce()
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('next browser')
    await recordOnce()
    expect(recorder.from).toEqual(['', ''])
  })
})

describe('useCapture, a take short of storage', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
    })
    localStorage.clear()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const startWith = async (secondsLeft: number, streamed = true) => {
    recorder.current = {
      ...fakeRecorder(),
      secondsLeft: () => secondsLeft,
      streamed: () => streamed,
    }
    const onLowStorage = vi.fn()
    const { result, unmount } = renderHook(() =>
      useCapture({ current: canvas() }, 'test', () => {}, undefined, {
        clock: true,
        onLowStorage,
      }),
    )
    await start(result)
    unmount()
    return onLowStorage
  }

  it('warns when the take has room for under two minutes', async () => {
    expect(await startWith(42)).toHaveBeenCalledWith(
      'storage is low: about 40 seconds of recording left',
    )
  })

  it('tells Safari 26 how long its take can run and that an update lifts the limit', async () => {
    oldSafari.current = true
    expect(await startWith(150, false)).toHaveBeenCalledWith(
      'Safari before version 27 holds a take in memory, so this take stops after about 3 minutes. Update Safari to record longer takes.',
    )
    oldSafari.current = false
  })

  it('says nothing when there is room', async () => {
    expect(await startWith(600)).not.toHaveBeenCalled()
  })
})

describe('lowStorageMessage', () => {
  it('counts short takes in seconds and longer ones in minutes', () => {
    expect(lowStorageMessage(8)).toBe(
      'storage is low: about 10 seconds of recording left',
    )
    expect(lowStorageMessage(2)).toBe(
      'storage is low: about 5 seconds of recording left',
    )
    expect(lowStorageMessage(115)).toBe(
      'storage is low: about 2 minutes of recording left',
    )
  })
})
