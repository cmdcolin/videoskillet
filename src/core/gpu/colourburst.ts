// The camera loop thrown open on a beat (signal/burst.ts), between slot A and
// compose. It reads the frames the ring has kept, and hands compose a picture
// with the outlines behind the subject.

import { BurstLoop, MAX_LAPS } from '../signal/burst'
import { ACTIVE_HEIGHT, ACTIVE_WIDTH } from '../signal/constants'
import burstSrc from './shaders/burst.wgsl?raw'
import burstKeySrc from './shaders/burst_key.wgsl?raw'

import type { BurstKnobs } from '../signal/burst'
import type { FrameRing } from './framering'

const HEAD = 8
const FLOATS = HEAD + MAX_LAPS * 8

export interface BurstDrive extends BurstKnobs {
  key: number // how far the slicing level is trimmed off the one it finds
  grain: number
  detail: number
}

export class ColourBurst {
  private loop = new BurstLoop()
  private device: GPUDevice
  private samp: GPUSampler
  private keyPl: GPUComputePipeline
  private pl: GPUComputePipeline
  private out: GPUTexture
  private keyBuf: GPUBuffer
  private uni: GPUBuffer
  private block = new ArrayBuffer(FLOATS * 4)
  private vals = new Float32Array(this.block)
  private count = new Uint32Array(this.block, 0, 1)

  constructor(device: GPUDevice, samp: GPUSampler) {
    this.device = device
    this.samp = samp
    const pipeline = (label: string, code: string) =>
      device.createComputePipeline({
        label,
        layout: 'auto',
        compute: {
          module: device.createShaderModule({ label, code }),
          entryPoint: label,
        },
      })
    this.keyPl = pipeline('burst_key', burstKeySrc)
    this.pl = pipeline('burst', burstSrc)
    this.out = device.createTexture({
      label: 'burst',
      size: [ACTIVE_WIDTH, ACTIVE_HEIGHT],
      format: 'rgba8unorm',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING,
    })
    this.keyBuf = device.createBuffer({
      label: 'burst key',
      size: 48,
      usage: GPUBufferUsage.STORAGE,
    })
    this.uni = device.createBuffer({
      label: 'burst',
      size: FLOATS * 4,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })
  }

  // The picture with the outlines behind it, or null once the last one has
  // gone and compose can read its own source again. `src` is what compose would
  // have read this frame.
  step(
    enc: GPUCommandEncoder,
    src: GPUTextureView,
    ring: FrameRing,
    now: number,
    frame: number,
    k: BurstDrive,
  ): GPUTextureView | null {
    this.loop.step(now, k.loop)
    const laps = this.loop.laps(now, k)
    if (laps.length === 0) return null
    this.count[0] = laps.length
    this.vals.set([k.key, k.grain, k.detail, frame % 65536], 1)
    laps.forEach((lap, i) => {
      // Grain never reaches 2, so the live picture always shows inside the lap
      // the loop shut behind.
      this.vals.set(
        [
          lap.zoom,
          lap.last ? 2 : lap.worn,
          lap.hue,
          ring.clock.at(now - lap.ageS * 1000),
        ],
        HEAD + i * 4,
      )
      this.vals.set(
        [Math.sin(lap.turn), Math.cos(lap.turn), 0, 0],
        HEAD + (MAX_LAPS + i) * 4,
      )
    })
    this.device.queue.writeBuffer(this.uni, 0, this.block)
    const cp = enc.beginComputePass()
    cp.setPipeline(this.keyPl)
    cp.setBindGroup(
      0,
      this.bind(this.keyPl, [src, this.samp, { buffer: this.keyBuf }]),
    )
    cp.dispatchWorkgroups(1)
    cp.setPipeline(this.pl)
    cp.setBindGroup(
      0,
      this.bind(this.pl, [
        { buffer: this.uni },
        src,
        ring.frames(),
        this.samp,
        { buffer: this.keyBuf },
        this.out.createView(),
      ]),
    )
    cp.dispatchWorkgroups(
      Math.ceil(ACTIVE_WIDTH / 8),
      Math.ceil(ACTIVE_HEIGHT / 8),
    )
    cp.end()
    return this.out.createView()
  }

  destroy(): void {
    this.out.destroy()
    this.keyBuf.destroy()
    this.uni.destroy()
  }

  private bind(pl: GPUComputePipeline, resources: GPUBindingResource[]) {
    return this.device.createBindGroup({
      label: pl.label,
      layout: pl.getBindGroupLayout(0),
      entries: resources.map((resource, binding) => ({ binding, resource })),
    })
  }
}
