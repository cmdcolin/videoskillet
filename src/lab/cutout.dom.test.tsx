import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import type { FromHost, ToHost } from './cutoutHost'

class FakeWorker {
  static all: FakeWorker[] = []
  static greeting: FromHost = { ready: true }
  posted: ToHost[] = []
  ended = false
  heard = new Map<string, (e: { data?: FromHost }) => void>()
  addEventListener(kind: string, hear: (e: { data?: FromHost }) => void) {
    this.heard.set(kind, hear)
  }
  say(data: FromHost) {
    this.heard.get('message')?.({ data })
  }
  constructor() {
    FakeWorker.all.push(this)
    queueMicrotask(() => this.say(FakeWorker.greeting))
  }
  postMessage(m: ToHost) {
    this.posted.push(m)
  }
  terminate() {
    this.ended = true
  }
  answer(how: 'cut' | 'dropped' = 'cut') {
    for (const { id } of this.posted.splice(0))
      this.say(
        how === 'cut'
          ? { id, bitmap: { close: () => {} } as ImageBitmap }
          : { id, dropped: true },
      )
  }
}

class FakeCanvas {
  width: number
  height: number
  constructor(w: number, h: number) {
    this.width = w
    this.height = h
  }
  getContext() {
    return { drawImage: () => {} }
  }
}

beforeEach(() => {
  FakeWorker.all = []
  FakeWorker.greeting = { ready: true }
  vi.resetModules()
  vi.useFakeTimers({
    toFake: ['performance', 'requestAnimationFrame', 'cancelAnimationFrame'],
  })
  vi.stubGlobal('Worker', FakeWorker)
  vi.stubGlobal('OffscreenCanvas', FakeCanvas)
  vi.stubGlobal(
    'VideoFrame',
    class {
      close = vi.fn()
    },
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const load = () => import('./cutout')
const frame = document.createElement('canvas')
const worker = () => FakeWorker.all.at(-1)!

test('a cut is sent at most once every 30 ms however often it is asked', async () => {
  const { personCut } = await load()
  const { cut } = await personCut(
    () => {},
    () => {},
  )
  let sent = 0
  for (let i = 0; i < 12; i++) {
    if (cut(frame, 640, 480)) sent++
    await vi.advanceTimersByTimeAsync(8)
    worker().answer()
  }
  expect(sent).toBe(3)
})

test('a frame waits for the one before it to come back', async () => {
  const { personCut } = await load()
  const painted = vi.fn()
  const { cut } = await personCut(painted, () => {})
  expect(cut(frame, 640, 480)).toBe(true)
  await vi.advanceTimersByTimeAsync(100)
  expect(cut(frame, 640, 480)).toBe(false)
  worker().answer()
  expect(painted).toHaveBeenCalledOnce()
  expect(cut(frame, 640, 480)).toBe(true)
})

test('a cut that has stopped paints nothing that comes back late', async () => {
  const { personCut } = await load()
  const painted = vi.fn()
  const { cut, stop } = await personCut(painted, () => {})
  cut(frame, 640, 480)
  await vi.advanceTimersByTimeAsync(0)
  stop()
  worker().answer()
  expect(painted).not.toHaveBeenCalled()
})

test('every cut hears a failed segmenter once, and the next cut opens a new one', async () => {
  const { personCut } = await load()
  const one = vi.fn()
  const two = vi.fn()
  await personCut(() => {}, one)
  await personCut(() => {}, two)
  expect(FakeWorker.all).toHaveLength(1)
  worker().say({ failed: true })
  worker().heard.get('error')?.({})
  expect(one).toHaveBeenCalledOnce()
  expect(two).toHaveBeenCalledOnce()
  expect(worker().ended).toBe(true)
  await personCut(
    () => {},
    () => {},
  )
  expect(FakeWorker.all).toHaveLength(2)
})

test('a segmenter that never opens rejects the cut', async () => {
  FakeWorker.greeting = { failed: true }
  const { personCut } = await load()
  await expect(
    personCut(
      () => {},
      () => {},
    ),
  ).rejects.toThrow()
})

test('a paused video is cut again only when it moves, takes a new source or its frame was dropped', async () => {
  const { cutOutPerson } = await load()
  const video = document.createElement('video')
  Object.defineProperties(video, {
    readyState: { value: 4 },
    videoWidth: { value: 640 },
    videoHeight: { value: 480 },
    paused: { value: true },
  })
  const stop = await cutOutPerson(
    video,
    () => {},
    () => {},
  )
  const sent = () => worker().posted.length
  await vi.advanceTimersByTimeAsync(500)
  expect(sent()).toBe(1)
  worker().answer()
  await vi.advanceTimersByTimeAsync(500)
  expect(sent()).toBe(0)
  video.currentTime = 2
  await vi.advanceTimersByTimeAsync(500)
  expect(sent()).toBe(1)
  worker().answer('dropped')
  await vi.advanceTimersByTimeAsync(500)
  expect(sent()).toBe(1)
  worker().answer()
  video.dispatchEvent(new Event('emptied'))
  await vi.advanceTimersByTimeAsync(500)
  expect(sent()).toBe(1)
  stop()
})

test('a picture the page may not read ends the cut', async () => {
  vi.stubGlobal(
    'VideoFrame',
    class {
      constructor() {
        throw new DOMException('tainted', 'SecurityError')
      }
      close = vi.fn()
    },
  )
  const { personCut } = await load()
  const failed = vi.fn()
  const { cut } = await personCut(() => {}, failed)
  cut(frame, 640, 480)
  await vi.advanceTimersByTimeAsync(100)
  expect(failed).toHaveBeenCalledOnce()
  expect(cut(frame, 640, 480)).toBe(false)
})
