// The camera loop thrown open on a beat (signal/burst.ts), between slot A and
// compose. It reads the frames the ring has kept, and hands compose a picture
// with the outlines behind the subject.

import { BurstLoop, MAX_LAPS } from '../signal/burst'
import { BoxKit } from './boxkit'
import burstSrc from './shaders/burst.wgsl?raw'

import type { BurstKnobs } from '../signal/burst'
import type { FrameRing } from './framering'

const HEAD = 8

export interface BurstDrive extends BurstKnobs {
  key: number // how far the slicing level is trimmed off the one it finds
  grain: number
  detail: number
}

export class ColourBurst {
  private loop = new BurstLoop()
  private kit: BoxKit
  private pl: GPUComputePipeline
  private out: GPUTexture

  constructor(device: GPUDevice, samp: GPUSampler) {
    this.kit = new BoxKit(device, samp, 'burst', HEAD + MAX_LAPS * 8)
    this.pl = this.kit.pipeline('burst', burstSrc)
    this.out = this.kit.picture()
  }

  // The picture with the outlines behind it, or null once the last one has
  // gone and compose can read its own source again. `src` is what compose would
  // have read this frame, and `key` is that picture's subject.
  step(
    enc: GPUCommandEncoder,
    src: GPUTextureView,
    key: GPUBuffer,
    ring: FrameRing,
    now: number,
    frame: number,
    aspect: number,
    k: BurstDrive,
  ): GPUTextureView | null {
    this.loop.step(now, k.loop, k.hueHz)
    const laps = this.loop.laps(now, k)
    if (laps.length === 0) return null
    const { vals } = this.kit
    vals.set([laps.length, k.key, k.grain, k.detail, frame % 65536, aspect])
    laps.forEach((lap, i) => {
      // Grain never reaches 2, so the live picture always shows inside the lap
      // the loop shut behind.
      vals.set(
        [
          lap.zoom,
          lap.last ? 2 : lap.worn,
          lap.hue,
          ring.clock.at(now - lap.ageS * 1000),
        ],
        HEAD + i * 4,
      )
      vals.set(
        [Math.sin(lap.turn), Math.cos(lap.turn), 0, 0],
        HEAD + (MAX_LAPS + i) * 4,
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
