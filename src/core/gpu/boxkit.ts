// What the colour burst needs from the GPU: its pipelines, its textures and one
// uniform block. It works on slot A's picture before compose reads it.

import { ACTIVE_HEIGHT, ACTIVE_WIDTH } from '../signal/constants'
import { BOX_LIB } from './boxlib'

const TILE = 8

export class BoxKit {
  readonly samp: GPUSampler
  readonly uni: GPUBuffer
  readonly vals: Float32Array<ArrayBuffer>
  private device: GPUDevice
  private label: string
  private owned: (GPUTexture | GPUBuffer)[] = []

  constructor(
    device: GPUDevice,
    samp: GPUSampler,
    label: string,
    floats: number,
  ) {
    this.device = device
    this.samp = samp
    this.label = label
    this.vals = new Float32Array(floats)
    this.uni = this.keep(
      device.createBuffer({
        label,
        size: this.vals.byteLength,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      }),
    )
  }

  private keep<T extends GPUTexture | GPUBuffer>(it: T): T {
    this.owned.push(it)
    return it
  }

  pipeline(entryPoint: string, code: string): GPUComputePipeline {
    return this.device.createComputePipeline({
      label: entryPoint,
      layout: 'auto',
      compute: {
        module: this.device.createShaderModule({
          label: entryPoint,
          code: BOX_LIB + code,
        }),
        entryPoint,
      },
    })
  }

  texture(w: number, h: number, format: GPUTextureFormat): GPUTexture {
    return this.keep(
      this.device.createTexture({
        label: this.label,
        size: [w, h],
        format,
        usage:
          GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING,
      }),
    )
  }

  // The picture the box hands compose.
  picture(): GPUTexture {
    return this.texture(ACTIVE_WIDTH, ACTIVE_HEIGHT, 'rgba8unorm')
  }

  storage(size: number): GPUBuffer {
    return this.keep(
      this.device.createBuffer({
        label: this.label,
        size,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      }),
    )
  }

  send(): void {
    this.device.queue.writeBuffer(this.uni, 0, this.vals)
  }

  bind(pl: GPUComputePipeline, resources: GPUBindingResource[]): GPUBindGroup {
    return this.device.createBindGroup({
      label: pl.label,
      layout: pl.getBindGroupLayout(0),
      entries: resources.map((resource, binding) => ({ binding, resource })),
    })
  }

  // One pass over `w` by `h` pixels.
  run(
    cp: GPUComputePassEncoder,
    pl: GPUComputePipeline,
    resources: GPUBindingResource[],
    w: number = ACTIVE_WIDTH,
    h: number = ACTIVE_HEIGHT,
  ): void {
    cp.setPipeline(pl)
    cp.setBindGroup(0, this.bind(pl, resources))
    cp.dispatchWorkgroups(Math.ceil(w / TILE), Math.ceil(h / TILE))
  }

  destroy(): void {
    for (const it of this.owned) it.destroy()
    this.owned = []
  }
}
