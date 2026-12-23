// The Eidophor's oil (signal/oilfilm.ts), between slot A and compose. The film
// is a texture of heights stepped several times a frame.

import { ACTIVE_HEIGHT, ACTIVE_WIDTH } from '../signal/constants'
import {
  OIL_COLS,
  OIL_ROWS,
  OilClock,
  oilDrag,
  oilPull,
} from '../signal/oilfilm'
import oilFaceSrc from './shaders/oil_face.wgsl?raw'
import oilWaveSrc from './shaders/oil_wave.wgsl?raw'

// How fast the hues turn over the whole film, so no two kicks match.
const HUE_HZ = 0.28

export interface OilDrive {
  charge: number // the beam's drive, 0 the film lies flat
  depthPx: number // how far a slope moves the picture
  tint: number // how strongly it splits the light
  settleS: number
}

export class OilFilm {
  private clock = new OilClock()
  private device: GPUDevice
  private samp: GPUSampler
  private wavePl: GPUComputePipeline
  private facePl: GPUComputePipeline
  private film: [GPUTexture, GPUTexture]
  private side: 0 | 1 = 0
  private out: GPUTexture
  private uni: GPUBuffer
  private vals = new Float32Array(8)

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
    this.wavePl = pipeline('oil_wave', oilWaveSrc)
    this.facePl = pipeline('oil_face', oilFaceSrc)
    const texture = (w: number, h: number, format: GPUTextureFormat) =>
      device.createTexture({
        label: 'oil film',
        size: [w, h],
        format,
        usage:
          GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING,
      })
    this.film = [
      texture(OIL_COLS, OIL_ROWS, 'rgba16float'),
      texture(OIL_COLS, OIL_ROWS, 'rgba16float'),
    ]
    this.out = texture(ACTIVE_WIDTH, ACTIVE_HEIGHT, 'rgba8unorm')
    this.uni = device.createBuffer({
      label: 'oil film',
      size: this.vals.byteLength,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })
  }

  // The picture seen through the film, or null while the film lies flat.
  step(
    enc: GPUCommandEncoder,
    src: GPUTextureView,
    now: number,
    k: OilDrive,
  ): GPUTextureView | null {
    const steps = this.clock.step(now, k.charge, k.settleS)
    if (steps === 0) return null
    this.vals.set([
      oilPull(k.charge),
      oilDrag(k.settleS),
      k.depthPx,
      k.tint,
      ((now / 1000) * HUE_HZ) % 1,
    ])
    this.device.queue.writeBuffer(this.uni, 0, this.vals)
    const views = [
      this.film[0].createView(),
      this.film[1].createView(),
    ] as const
    const uni = { buffer: this.uni }
    const waves = ([0, 1] as const).map(from =>
      this.bind(this.wavePl, [
        uni,
        src,
        this.samp,
        views[from],
        views[from === 0 ? 1 : 0],
      ]),
    )
    const cp = enc.beginComputePass()
    cp.setPipeline(this.wavePl)
    for (let n = 0; n < steps; n++) {
      cp.setBindGroup(0, waves[this.side])
      cp.dispatchWorkgroups(Math.ceil(OIL_COLS / 8), Math.ceil(OIL_ROWS / 8))
      this.side = this.side === 0 ? 1 : 0
    }
    cp.setPipeline(this.facePl)
    cp.setBindGroup(
      0,
      this.bind(this.facePl, [
        uni,
        src,
        this.samp,
        views[this.side],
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
    for (const t of [...this.film, this.out]) t.destroy()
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
