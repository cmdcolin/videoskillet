import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { cutoutHost } from './cutoutHost'

import type { Delegate, Frame, FromHost, Segmenter } from './cutoutHost'

class FakeCanvas {
  width: number
  height: number
  constructor(w: number, h: number) {
    this.width = w
    this.height = h
  }
  getContext() {
    return { drawImage: () => {}, putImageData: () => {} }
  }
  transferToImageBitmap() {
    return { close: () => {} }
  }
}

beforeEach(() => {
  vi.stubGlobal('OffscreenCanvas', FakeCanvas)
  vi.stubGlobal(
    'ImageData',
    class {
      data: Uint8ClampedArray
      constructor(w: number, h: number) {
        this.data = new Uint8ClampedArray(w * h * 4)
      }
    },
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const mask = {
  width: 2,
  height: 2,
  getAsFloat32Array: () => new Float32Array(4),
}

// A segmenter for `on` that cuts, or throws on every frame when `breaks`.
const segmenter = (breaks: boolean, stamps: number[] = []): Segmenter => ({
  segmentForVideo: ((_f: Frame, at: number, back: (r: unknown) => void) => {
    if (breaks) throw new Error('lost the GPU')
    stamps.push(at)
    back({ confidenceMasks: [mask] })
  }) as Segmenter['segmentForVideo'],
  close: () => {},
})

const frame = () => ({
  displayWidth: 640,
  displayHeight: 480,
  close: vi.fn(),
})

const host = (open: (on: Delegate) => Promise<Segmenter>) => {
  const posted: FromHost[] = []
  const send = cutoutHost(open, m => posted.push(m))
  let id = 0
  const cut = async () => {
    const f = frame()
    await send({ id: ++id, frame: f as unknown as VideoFrame })
    return f
  }
  return { posted, cut }
}

test('a model that will not open on the GPU opens on the CPU', async () => {
  const opened: Delegate[] = []
  const { posted, cut } = host(on => {
    opened.push(on)
    return on === 'GPU'
      ? Promise.reject(new Error('no WebGL'))
      : Promise.resolve(segmenter(false))
  })
  await cut()
  expect(opened).toEqual(['GPU', 'CPU'])
  expect(posted[0]).toEqual({ ready: true })
  expect(posted[1]).toHaveProperty('bitmap')
})

test('a GPU that fails on a frame drops it and moves the model to the CPU', async () => {
  const { posted, cut } = host(on => Promise.resolve(segmenter(on === 'GPU')))
  const first = await cut()
  await cut()
  expect(posted[1]).toEqual({ id: 1, dropped: true })
  expect(posted[2]).toMatchObject({ id: 2 })
  expect(posted.slice(2).filter(m => 'bitmap' in m)).toHaveLength(1)
  expect(first.close).toHaveBeenCalled()
})

test('a CPU that fails says so once and drops every later frame', async () => {
  const { posted, cut } = host(() => Promise.resolve(segmenter(true)))
  await cut()
  await cut()
  await cut()
  expect(posted.filter(m => 'failed' in m)).toHaveLength(1)
  expect(posted.filter(m => 'bitmap' in m)).toHaveLength(0)
})

test('a model that opens nowhere says so', async () => {
  const { posted, cut } = host(() => Promise.reject(new Error('no wasm')))
  const f = await cut()
  expect(posted[0]).toEqual({ failed: true })
  expect(f.close).toHaveBeenCalled()
})

test('the segmenter is handed rising timestamps', async () => {
  vi.useFakeTimers({ toFake: ['performance'] })
  const stamps: number[] = []
  const { cut } = host(() => Promise.resolve(segmenter(false, stamps)))
  await cut()
  await cut()
  vi.useRealTimers()
  expect(stamps[1]).toBeGreaterThan(stamps[0]!)
})

test('a cut that cannot be drawn ends the cutout and leaves the GPU alone', async () => {
  const opened: Delegate[] = []
  vi.stubGlobal(
    'OffscreenCanvas',
    class extends FakeCanvas {
      override transferToImageBitmap(): { close: () => void } {
        throw new Error('no pixels')
      }
    },
  )
  const { posted, cut } = host(on => {
    opened.push(on)
    return Promise.resolve(segmenter(false))
  })
  await cut()
  await cut()
  expect(opened).toEqual(['GPU'])
  expect(posted.filter(m => 'failed' in m)).toHaveLength(1)
  expect(posted.filter(m => 'bitmap' in m)).toHaveLength(0)
})
