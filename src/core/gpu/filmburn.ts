// Film burning in the gate (signal/filmburn.ts), between slot A and compose.

import { BURN_COLS, BURN_ROWS, BurnClock } from '../signal/filmburn'
import { BoxKit, latest } from './boxkit'
import burnFaceSrc from './shaders/burn_face.wgsl?raw'
import burnFilmSrc from './shaders/burn_film.wgsl?raw'

import type { Pair } from './boxkit'

// Places the film catches, more or less, on a picture without outlines.
const SEEDS = 34

export interface BurnDrive {
  lamp: number // past the jump of a kick, the film catches
  speed: number // how fast the burn runs
  lipS: number // how long a point takes to burn through
  printDeg: number // how far round the wheel the next print's colours are
}

export class FilmBurn {
  private clock = new BurnClock()
  private kit: BoxKit
  private filmPl: GPUComputePipeline
  private facePl: GPUComputePipeline
  private film: Pair
  private out: GPUTexture

  constructor(device: GPUDevice, samp: GPUSampler) {
    this.kit = new BoxKit(device, samp, 'film burn', 8)
    this.filmPl = this.kit.pipeline('burn_film', burnFilmSrc)
    this.facePl = this.kit.pipeline('burn_face', burnFaceSrc)
    this.film = this.kit.pair(BURN_COLS, BURN_ROWS)
    this.out = this.kit.picture()
  }

  // The film on the screen, or null while the true print shows whole.
  step(
    enc: GPUCommandEncoder,
    src: GPUTextureView,
    key: GPUBuffer,
    now: number,
    frame: number,
    k: BurnDrive,
  ): GPUTextureView | null {
    const burn = this.clock.step(now, k.lamp)
    if (burn === null) return null
    const { kit } = this
    kit.vals.set([
      burn.print,
      burn.catching ? 1 : 0,
      k.speed,
      SEEDS,
      Math.max(k.lipS, 0.02),
      k.printDeg / 360,
      frame % 65536,
    ])
    kit.send()
    const uni = { buffer: kit.uni }
    const cp = enc.beginComputePass()
    kit.walk(
      cp,
      this.filmPl,
      this.film,
      burn.steps,
      [BURN_COLS, BURN_ROWS],
      (from, to) => [uni, src, kit.samp, { buffer: key }, from, to],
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
