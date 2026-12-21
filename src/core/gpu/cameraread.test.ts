import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CameraRead, type CameraSink } from './cameraread'

// A buffer that maps the way WebGPU does: a buffer still mapped refuses a
// second map, and the mapped range is gone once it is unmapped.
function buffer(size: number, refuse: () => boolean) {
  let mapState: GPUBufferMapState = 'unmapped'
  const bytes = new Uint8Array(size).fill(7)
  const b = {
    size,
    destroyed: false,
    get mapState() {
      return mapState
    },
    mapAsync: () => {
      if (refuse()) return Promise.reject(new Error('device lost'))
      if (mapState !== 'unmapped') {
        return Promise.reject(new Error('buffer is already mapped'))
      }
      mapState = 'mapped'
      return Promise.resolve(undefined)
    },
    getMappedRange: () => {
      if (mapState !== 'mapped') throw new Error('not mapped')
      return bytes.buffer
    },
    unmap: () => {
      mapState = 'unmapped'
    },
    destroy: () => {
      b.destroyed = true
    },
  }
  return b
}

const pass = {
  setPipeline: () => undefined,
  setBindGroup: () => undefined,
  dispatchWorkgroups: () => undefined,
  end: () => undefined,
}

function setup(refuse = () => false) {
  const made: ReturnType<typeof buffer>[] = []
  const device = {
    createBuffer: ({ size }: GPUBufferDescriptor) => {
      const b = buffer(size, refuse)
      made.push(b)
      return b as unknown as GPUBuffer
    },
    createShaderModule: () => ({}) as GPUShaderModule,
    createComputePipeline: () =>
      ({ getBindGroupLayout: () => ({}) }) as unknown as GPUComputePipeline,
    createSampler: () => ({}) as GPUSampler,
    createBindGroup: () => ({}) as GPUBindGroup,
  }
  const enc = {
    beginComputePass: () => pass as unknown as GPUComputePassEncoder,
    copyBufferToBuffer: () => undefined,
  }
  const presented = { createView: () => ({}) } as unknown as GPUTexture
  const got: { bytes: number[]; at: number }[] = []
  const fails: string[] = []
  const sink: CameraSink = {
    frame: (bytes, at) => got.push({ bytes: [...bytes.subarray(0, 2)], at }),
    fail: m => fails.push(m),
  }
  return { device, enc, presented, got, fails, sink, made }
}

const settle = () => new Promise(r => setTimeout(r, 0))

describe('CameraRead', () => {
  beforeEach(() => {
    vi.stubGlobal('GPUBufferUsage', {
      COPY_DST: 8,
      COPY_SRC: 4,
      MAP_READ: 1,
      STORAGE: 128,
    })
    vi.stubGlobal('GPUMapMode', { READ: 1 })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('rounds the width down to even and sizes buffers at two bytes a pixel', () => {
    const t = setup()
    const read = new CameraRead(t.device, 1075, 808, t.sink)
    expect(read.width).toBe(1074)
    expect(t.made.every(b => b.size === 1074 * 2 * 808)).toBe(true)
  })

  it('hands the sink the mapped bytes and puts the buffer back', async () => {
    const t = setup()
    const read = new CameraRead(t.device, 4, 2, t.sink)
    for (let i = 0; i < 5; i++) {
      const buf = read.copy(t.enc, t.presented)
      expect(buf).not.toBeNull()
      if (buf !== null) read.flush(buf, i)
      await settle()
    }
    expect(t.got.map(g => g.at)).toEqual([0, 1, 2, 3, 4])
    expect(t.got[0]?.bytes).toEqual([7, 7])
    expect(t.fails).toEqual([])
  })

  it('skips a frame when every buffer is in flight', () => {
    const t = setup()
    const read = new CameraRead(t.device, 4, 2, t.sink)
    const bufs = [1, 2, 3].map(() => read.copy(t.enc, t.presented))
    expect(bufs.every(b => b !== null)).toBe(true)
    expect(read.copy(t.enc, t.presented)).toBeNull()
  })

  it('returns a refused map to the pool and says why', async () => {
    let refuse = true
    const t = setup(() => refuse)
    const read = new CameraRead(t.device, 4, 2, t.sink)
    for (let i = 0; i < 4; i++) {
      const buf = read.copy(t.enc, t.presented)
      if (buf !== null) read.flush(buf, i)
      await settle()
    }
    expect(t.fails).toHaveLength(4)
    expect(t.fails[0]).toContain('device lost')
    refuse = false
    const buf = read.copy(t.enc, t.presented)
    expect(buf).not.toBeNull()
  })

  it('a sink that throws still gets the buffer back to the pool', async () => {
    const t = setup()
    const read = new CameraRead(t.device, 4, 2, {
      frame: () => {
        throw new Error('sink broke')
      },
      fail: m => t.fails.push(m),
    })
    for (let i = 0; i < 4; i++) {
      const buf = read.copy(t.enc, t.presented)
      expect(buf).not.toBeNull()
      if (buf !== null) read.flush(buf, i)
      await settle()
    }
    expect(t.fails).toEqual(Array(4).fill('sink broke'))
  })
})
