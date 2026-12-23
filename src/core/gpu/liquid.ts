// The picture in a dish of liquid (signal/liquid.ts), between slot A and
// compose.

import {
  FLOW_COLS,
  FLOW_ROWS,
  LIQUID_COLS,
  LIQUID_ROWS,
  LiquidClock,
} from '../signal/liquid'
import { BoxKit, latest } from './boxkit'
import liquidCarrySrc from './shaders/liquid_carry.wgsl?raw'
import liquidFaceSrc from './shaders/liquid_face.wgsl?raw'
import liquidFlowSrc from './shaders/liquid_flow.wgsl?raw'

import type { Pair } from './boxkit'

export interface LiquidDrive {
  stir: number // the hand on the glass, 0 lets go
  swirlPx: number // how wide the liquid's own swirls are
  dyes: number // how far apart the dyes are carried
  unwindS: number // how long it takes to run back
}

export class Liquid {
  private clock = new LiquidClock()
  private kit: BoxKit
  private flowPl: GPUComputePipeline
  private carryPl: GPUComputePipeline
  private facePl: GPUComputePipeline
  private flow: GPUTexture
  private dish: Pair
  private out: GPUTexture

  constructor(device: GPUDevice, samp: GPUSampler) {
    this.kit = new BoxKit(device, samp, 'liquid', 8)
    this.flowPl = this.kit.pipeline('liquid_flow', liquidFlowSrc)
    this.carryPl = this.kit.pipeline('liquid_carry', liquidCarrySrc)
    this.facePl = this.kit.pipeline('liquid_face', liquidFaceSrc)
    this.flow = this.kit.texture(FLOW_COLS, FLOW_ROWS, 'rgba16float')
    this.dish = this.kit.pair(LIQUID_COLS, LIQUID_ROWS)
    this.out = this.kit.picture()
  }

  // The marbled picture, or null once it lies as it started.
  step(
    enc: GPUCommandEncoder,
    src: GPUTextureView,
    now: number,
    k: LiquidDrive,
  ): GPUTextureView | null {
    const stir = this.clock.step(now, k.stir, k.unwindS)
    if (stir === null) return null
    const { kit } = this
    kit.vals.set([
      stir.push,
      stir.keep,
      stir.seed,
      Math.max(k.swirlPx, 4),
      k.dyes,
    ])
    kit.send()
    const uni = { buffer: kit.uni }
    const flow = this.flow.createView()
    const cp = enc.beginComputePass()
    kit.run(cp, this.flowPl, [uni, src, kit.samp, flow], FLOW_COLS, FLOW_ROWS)
    kit.walk(
      cp,
      this.carryPl,
      this.dish,
      stir.steps,
      [LIQUID_COLS, LIQUID_ROWS],
      (from, to) => [uni, kit.samp, flow, from, to],
    )
    kit.run(cp, this.facePl, [
      uni,
      src,
      kit.samp,
      latest(this.dish),
      this.out.createView(),
    ])
    cp.end()
    return this.out.createView()
  }

  destroy(): void {
    this.kit.destroy()
  }
}
