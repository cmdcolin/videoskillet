// Film melting in the gate (signal/melt.ts), between slot A and compose.

import { MELT_COLS, MELT_ROWS, MeltClock } from '../signal/melt'
import { BoxKit, latest } from './boxkit'
import meltFaceSrc from './shaders/melt_face.wgsl?raw'
import meltRunSrc from './shaders/melt_run.wgsl?raw'

import type { Pair } from './boxkit'

export interface MeltDrive {
  heat: number // the lamp, 0 the film is set
  stringPx: number // how wide a string is
  dyes: number // how far apart the dyes run
  setS: number // how long the film takes to draw back up
}

export class FilmMelt {
  private clock = new MeltClock()
  private kit: BoxKit
  private runPl: GPUComputePipeline
  private facePl: GPUComputePipeline
  private film: Pair
  private out: GPUTexture

  constructor(device: GPUDevice, samp: GPUSampler) {
    this.kit = new BoxKit(device, samp, 'film melt', 8)
    this.runPl = this.kit.pipeline('melt_run', meltRunSrc)
    this.facePl = this.kit.pipeline('melt_face', meltFaceSrc)
    this.film = this.kit.pair(MELT_COLS, MELT_ROWS)
    this.out = this.kit.picture()
  }

  // The film as it runs, or null once it has set.
  step(
    enc: GPUCommandEncoder,
    src: GPUTextureView,
    now: number,
    k: MeltDrive,
  ): GPUTextureView | null {
    const melt = this.clock.step(now, k.heat, k.setS)
    if (melt === null) return null
    const { kit } = this
    kit.vals.set([
      melt.fall,
      melt.keep,
      melt.seed,
      Math.max(k.stringPx, 2),
      k.dyes,
    ])
    kit.send()
    const uni = { buffer: kit.uni }
    const cp = enc.beginComputePass()
    kit.walk(
      cp,
      this.runPl,
      this.film,
      melt.steps,
      [MELT_COLS, MELT_ROWS],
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
