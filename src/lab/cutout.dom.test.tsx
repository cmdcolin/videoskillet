import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { cutOutPerson, personCut } from './cutout'

const stamps: number[] = []

vi.mock('@mediapipe/tasks-vision', () => ({
  ImageSegmenter: {
    createFromOptions: () =>
      Promise.resolve({
        segmentForVideo: (_frame: unknown, at: number) => stamps.push(at),
        close: () => {},
      }),
  },
}))

class FakeCanvas {
  width = 1
  height = 1
  getContext() {
    return { drawImage: () => {}, putImageData: () => {} }
  }
}

beforeEach(() => {
  stamps.length = 0
  vi.useFakeTimers({
    toFake: ['performance', 'requestAnimationFrame', 'cancelAnimationFrame'],
  })
  vi.stubGlobal('OffscreenCanvas', FakeCanvas)
  vi.stubGlobal('ImageData', Object)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const frame = document.createElement('canvas')

test('a cut runs at most once every 30 ms however often it is asked', async () => {
  const { cut } = await personCut(
    () => {},
    () => {},
  )
  const taken = []
  for (let i = 0; i < 12; i++) {
    taken.push(cut(frame, 640, 480))
    vi.advanceTimersByTime(8)
  }
  expect(taken.filter(Boolean)).toHaveLength(3)
  expect(taken[0]).toBe(true)
})

test('two cuts on one page hand the segmenter rising timestamps', async () => {
  const one = await personCut(
    () => {},
    () => {},
  )
  const two = await personCut(
    () => {},
    () => {},
  )
  one.cut(frame, 640, 480)
  two.cut(frame, 640, 480)
  one.cut(frame, 640, 480)
  expect(stamps).toHaveLength(2)
  expect(stamps[1]).toBeGreaterThan(stamps[0]!)
})

test('a paused video is cut again only when it moves or takes a new source', async () => {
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
  vi.advanceTimersByTime(500)
  expect(stamps).toHaveLength(1)
  video.currentTime = 2
  vi.advanceTimersByTime(500)
  expect(stamps).toHaveLength(2)
  video.dispatchEvent(new Event('emptied'))
  vi.advanceTimersByTime(500)
  expect(stamps).toHaveLength(3)
  stop()
})
