// What a box on input A needs from the GPU: its pipelines, its textures and one
// uniform block. The boxes (colourburst.ts, oilfilm.ts, filmburn.ts, liquid.ts,
// melt.ts, staticarc.ts, copier.ts) work on slot A's picture before compose
// reads it.

import { ACTIVE_HEIGHT, ACTIVE_WIDTH } from '../signal/constants'
import { BOX_LIB } from './boxlib'

const TILE = 8

// Two textures that take turns, for a pass that reads its own last result.
export interface Pair {
  views: readonly [GPUTextureView, GPUTextureView]
  side: 0 | 1
}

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

  pair(w: number, h: number): Pair {
    const view = () => this.texture(w, h, 'rgba16float').createView()
    return { views: [view(), view()], side: 0 }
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

  // `steps` passes over a pair, each reading what the last one wrote.
  // `resources` gives the bindings for one direction.
  walk(
    cp: GPUComputePassEncoder,
    pl: GPUComputePipeline,
    pair: Pair,
    steps: number,
    [w, h]: readonly [number, number],
    resources: (
      from: GPUTextureView,
      to: GPUTextureView,
    ) => GPUBindingResource[],
  ): void {
    const [a, b] = pair.views
    const ways = [
      this.bind(pl, resources(a, b)),
      this.bind(pl, resources(b, a)),
    ] as const
    cp.setPipeline(pl)
    for (let n = 0; n < steps; n++) {
      cp.setBindGroup(0, ways[pair.side])
      cp.dispatchWorkgroups(Math.ceil(w / TILE), Math.ceil(h / TILE))
      pair.side = pair.side === 0 ? 1 : 0
    }
  }

  destroy(): void {
    for (const it of this.owned) it.destroy()
    this.owned = []
  }
}

// The side of a pair that was written last.
export const latest = (pair: Pair): GPUTextureView => pair.views[pair.side]
