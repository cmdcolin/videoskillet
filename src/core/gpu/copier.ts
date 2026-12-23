// The photocopier (signal/copier.ts), between slot A and compose. It reads the
// moment each line was lit out of the frame ring.

import { CopierClock, PASSES, SLICES } from '../signal/copier'
import { BoxKit } from './boxkit'
import copierSrc from './shaders/copier.wgsl?raw'

import type { CopierKnobs } from '../signal/copier'
import type { FrameRing } from './framering'

const HEAD = 8
const SLICE_AT = HEAD + PASSES * 4

export interface CopierDrive extends CopierKnobs {
  lamp: number // a jump sends the lamp down the glass
  grain: number // toner grain
}

export class Copier {
  private clock = new CopierClock()
  private kit: BoxKit
  private pl: GPUComputePipeline
  private out: GPUTexture

  constructor(device: GPUDevice, samp: GPUSampler) {
    this.kit = new BoxKit(device, samp, 'copier', SLICE_AT + PASSES * SLICES)
    this.pl = this.kit.pipeline('copier', copierSrc)
    this.out = this.kit.picture()
  }

  // The copy, or null once the last of the ink has worn off.
  step(
    enc: GPUCommandEncoder,
    src: GPUTextureView,
    key: GPUBuffer,
    ring: FrameRing,
    now: number,
    k: CopierDrive,
  ): GPUTextureView | null {
    const passes = this.clock.step(now, k.lamp, k)
    if (passes.length === 0) return null
    const { vals } = this.kit
    vals.set([passes.length, k.sweepS, Math.max(k.inkS, 0.02), k.grain])
    passes.forEach((pass, i) => {
      vals.set([pass.ageS, pass.hue], HEAD + i * 4)
      const set = now - pass.ageS * 1000
      for (let n = 0; n < SLICES; n++)
        vals[SLICE_AT + i * SLICES + n] = ring.clock.at(
          Math.min(now, set + ((n + 0.5) / SLICES) * k.sweepS * 1000),
        )
    })
    this.kit.send()
    const cp = enc.beginComputePass()
    this.kit.run(cp, this.pl, [
      { buffer: this.kit.uni },
      src,
      ring.frames(),
      this.kit.samp,
      { buffer: key },
      this.out.createView(),
    ])
    cp.end()
    return this.out.createView()
  }

  destroy(): void {
    this.kit.destroy()
  }
}
