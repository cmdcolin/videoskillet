// The Eidophor's oil (signal/oilfilm.ts), between slot A and compose. The film
// is a texture of heights stepped several times a frame.

import {
  OIL_COLS,
  OIL_ROWS,
  OilClock,
  oilDrag,
  oilPull,
} from '../signal/oilfilm'
import { BoxKit, latest } from './boxkit'
import oilFaceSrc from './shaders/oil_face.wgsl?raw'
import oilWaveSrc from './shaders/oil_wave.wgsl?raw'

import type { Pair } from './boxkit'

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
  private kit: BoxKit
  private wavePl: GPUComputePipeline
  private facePl: GPUComputePipeline
  private film: Pair
  private out: GPUTexture

  constructor(device: GPUDevice, samp: GPUSampler) {
    this.kit = new BoxKit(device, samp, 'oil film', 8)
    this.wavePl = this.kit.pipeline('oil_wave', oilWaveSrc)
    this.facePl = this.kit.pipeline('oil_face', oilFaceSrc)
    this.film = this.kit.pair(OIL_COLS, OIL_ROWS)
    this.out = this.kit.picture()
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
    const { kit } = this
    kit.vals.set([
      oilPull(k.charge),
      oilDrag(k.settleS),
      k.depthPx,
      k.tint,
      ((now / 1000) * HUE_HZ) % 1,
    ])
    kit.send()
    const uni = { buffer: kit.uni }
    const cp = enc.beginComputePass()
    kit.walk(
      cp,
      this.wavePl,
      this.film,
      steps,
      [OIL_COLS, OIL_ROWS],
      (from, to) => [uni, src, kit.samp, from, to],
    )
    kit.run(cp, this.facePl, [
      uni,
      src,
      kit.samp,
      latest(this.film),
      this.out.createView(),
    ])
    cp.end()
    return this.out.createView()
  }

  destroy(): void {
    this.kit.destroy()
  }
}
