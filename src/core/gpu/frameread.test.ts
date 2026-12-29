import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FrameRead, fitInside } from './frameread'

// A staging buffer that maps the way WebGPU does: a buffer still mapped
// refuses a second map.
function stagingBuffer(size: number, refuse: () => boolean = () => false) {
  let mapState: GPUBufferMapState = 'unmapped'
  const buffer: GPUBuffer = {
    __brand: 'GPUBuffer',
    label: '',
    size,
    usage: 0,
    get mapState() {
      return mapState
    },
    mapAsync: () => {
      if (refuse()) return Promise.reject(new Error('device lost'))
      const free = mapState === 'unmapped'
      if (free) mapState = 'mapped'
      return free
        ? Promise.resolve(undefined)
        : Promise.reject(new Error('buffer is already mapped'))
    },
    getMappedRange: () => new ArrayBuffer(size),
    unmap: () => {
      mapState = 'unmapped'
      return undefined
    },
    destroy: () => undefined,
  }
  return buffer
}

const unused = () => {
  throw new Error('only a take at a different size reaches this')
}

// 64 pixels wide is a 256-byte row, so the copy needs neither packing nor the
// rescale pass.
const WIDTH = 64
const HEIGHT = 2

const presented: GPUTexture = {
  __brand: 'GPUTexture',
  label: '',
  width: WIDTH,
  height: HEIGHT,
  depthOrArrayLayers: 1,
  mipLevelCount: 1,
  sampleCount: 1,
  dimension: '2d',
  format: 'bgra8unorm',
  usage: 0,
  createView: unused,
  destroy: () => undefined,
}

const deviceWith = (refuse?: () => boolean) => ({
  createBuffer: ({ size }: GPUBufferDescriptor) => stagingBuffer(size, refuse),
  createTexture: unused,
  createShaderModule: unused,
  createRenderPipeline: unused,
  createSampler: unused,
  createBindGroup: unused,
})

const enc = {
  copyTextureToBuffer: () => undefined,
  beginRenderPass: unused,
}

describe('FrameRead', () => {
  let failFrames = 0
  beforeEach(() => {
    failFrames = 0
    vi.stubGlobal('GPUBufferUsage', { COPY_DST: 8, MAP_READ: 1 })
    vi.stubGlobal('GPUMapMode', { READ: 1 })
    vi.stubGlobal(
      'VideoFrame',
      class {
        closed = false
        constructor() {
          if (failFrames > 0) {
            failFrames -= 1
            throw new Error('VideoFrame refused the buffer')
          }
        }
        close() {
          this.closed = true
        }
      },
    )
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('returns a buffer to the pool when a frame cannot be built', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    let received = 0
    const failures: string[] = []
    const read = new FrameRead(deviceWith(), WIDTH, HEIGHT, 'bgra8unorm', {
      frame: () => {
        received += 1
      },
      fail: m => failures.push(m),
    })
    failFrames = 3
    for (let frame = 0; frame < 6; frame++) {
      const buf = read.copy(enc, presented)
      expect(buf, `frame ${frame} found no free buffer`).not.toBeNull()
      if (buf !== null) read.flush(buf, frame)
      await vi.waitFor(() =>
        expect(logged.mock.calls.length + received).toBe(frame + 1),
      )
    }
    expect(received).toBe(3)
    expect(logged).toHaveBeenCalledTimes(3)
    expect(failures).toEqual(Array(3).fill('VideoFrame refused the buffer'))
  })

  it('returns a buffer to the pool and says why when its map is refused', async () => {
    let refusals = 3
    let received = 0
    const failures: string[] = []
    const read = new FrameRead(
      deviceWith(() => refusals-- > 0),
      WIDTH,
      HEIGHT,
      'bgra8unorm',
      {
        frame: () => {
          received += 1
        },
        fail: m => failures.push(m),
      },
    )
    for (let frame = 0; frame < 6; frame++) {
      const buf = read.copy(enc, presented)
      expect(buf, `frame ${frame} found no free buffer`).not.toBeNull()
      if (buf !== null) read.flush(buf, frame)
      await vi.waitFor(() => expect(failures.length + received).toBe(frame + 1))
    }
    expect(received).toBe(3)
    expect(failures).toEqual(Array(3).fill('map: device lost'))
  })

  it('says nothing once it is destroyed', async () => {
    const failures: string[] = []
    const read = new FrameRead(
      deviceWith(() => true),
      WIDTH,
      HEIGHT,
      'bgra8unorm',
      { frame: unused, fail: m => failures.push(m) },
    )
    const buf = read.copy(enc, presented)
    read.destroy()
    if (buf !== null) read.flush(buf, 0)
    await new Promise(r => setTimeout(r, 0))
    expect(failures).toEqual([])
  })
})

describe('fitInside', () => {
  it('pillarboxes a narrower picture and keeps its shape', () => {
    expect(
      fitInside({ width: 800, height: 800 }, { width: 1600, height: 900 }),
    ).toEqual({
      x: 350,
      y: 0,
      width: 900,
      height: 900,
    })
  })

  it('letterboxes a wider picture', () => {
    expect(
      fitInside({ width: 2000, height: 500 }, { width: 1000, height: 500 }),
    ).toEqual({
      x: 0,
      y: 125,
      width: 1000,
      height: 250,
    })
  })

  it('stays inside the take at every size', () => {
    for (let w = 301; w < 2600; w += 37) {
      for (let h = 203; h < 1700; h += 41) {
        const dst = { width: 1278, height: 718 }
        const f = fitInside({ width: w, height: h }, dst)
        expect(f.x).toBeGreaterThanOrEqual(0)
        expect(f.y).toBeGreaterThanOrEqual(0)
        expect(f.x + f.width).toBeLessThanOrEqual(dst.width)
        expect(f.y + f.height).toBeLessThanOrEqual(dst.height)
      }
    }
  })
})
