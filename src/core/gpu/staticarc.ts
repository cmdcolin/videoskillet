// Sparks across the film (signal/staticarc.ts), between slot A and compose.

import { ARC_COLS, ARC_ROWS, ArcClock } from '../signal/staticarc'
import { BoxKit, latest } from './boxkit'
import arcFaceSrc from './shaders/arc_face.wgsl?raw'
import arcGlowSrc from './shaders/arc_glow.wgsl?raw'
import arcPathSrc from './shaders/arc_path.wgsl?raw'
import arcRunSrc from './shaders/arc_run.wgsl?raw'
import arcSheetSrc from './shaders/arc_sheet.wgsl?raw'

import type { Pair } from './boxkit'

// Sparks, in groups of 64.
const SPARK_GROUPS = 64

export interface ArcDrive {
  volts: number // the charge, and so how far the sparks reach
  crooked: number // how uneven the film is
  thick: number // how wide a spark burns
  holdS: number // how long the afterglow lasts
}

export class StaticArc {
  private clock = new ArcClock()
  private kit: BoxKit
  private sheetPl: GPUComputePipeline
  private pathPl: GPUComputePipeline
  private runPl: GPUComputePipeline
  private glowPl: GPUComputePipeline
  private facePl: GPUComputePipeline
  private sheet: Pair
  private glow: GPUTexture
  private crossed: GPUBuffer
  private out: GPUTexture

  constructor(device: GPUDevice, samp: GPUSampler) {
    this.kit = new BoxKit(device, samp, 'static', 8)
    this.sheetPl = this.kit.pipeline('arc_sheet', arcSheetSrc)
    this.pathPl = this.kit.pipeline('arc_path', arcPathSrc)
    this.runPl = this.kit.pipeline('arc_run', arcRunSrc)
    this.glowPl = this.kit.pipeline('arc_glow', arcGlowSrc)
    this.facePl = this.kit.pipeline('arc_face', arcFaceSrc)
    this.sheet = this.kit.pair(ARC_COLS, ARC_ROWS)
    this.glow = this.kit.texture(ARC_COLS, ARC_ROWS, 'rgba16float')
    this.crossed = this.kit.storage(ARC_COLS * ARC_ROWS * 4)
    this.out = this.kit.picture()
  }

  // The picture with sparks across it, or null when there are none.
  step(
    enc: GPUCommandEncoder,
    src: GPUTextureView,
    key: GPUBuffer,
    now: number,
    frame: number,
    k: ArcDrive,
  ): GPUTextureView | null {
    const arc = this.clock.step(now, k.volts, k.holdS)
    if (arc === null) return null
    const { kit } = this
    kit.vals.set([
      arc.reach,
      arc.light,
      arc.seed,
      arc.hue,
      arc.fresh ? 1 : 0,
      k.crooked,
      k.thick,
      frame % 65536,
    ])
    kit.send()
    const uni = { buffer: kit.uni }
    const crossed = { buffer: this.crossed }
    const glow = this.glow.createView()
    const size = [ARC_COLS, ARC_ROWS] as const
    enc.clearBuffer(this.crossed)
    const cp = enc.beginComputePass()
    kit.walk(cp, this.sheetPl, this.sheet, 1, size, (from, to) => [
      uni,
      src,
      kit.samp,
      { buffer: key },
      from,
      to,
    ])
    kit.walk(cp, this.pathPl, this.sheet, arc.steps, size, (from, to) => [
      from,
      to,
    ])
    const sheet = latest(this.sheet)
    cp.setPipeline(this.runPl)
    cp.setBindGroup(0, kit.bind(this.runPl, [uni, sheet, crossed]))
    cp.dispatchWorkgroups(SPARK_GROUPS)
    kit.run(cp, this.glowPl, [crossed, glow], ARC_COLS, ARC_ROWS)
    kit.run(cp, this.facePl, [
      uni,
      src,
      kit.samp,
      sheet,
      glow,
      crossed,
      this.out.createView(),
    ])
    cp.end()
    return this.out.createView()
  }

  destroy(): void {
    this.kit.destroy()
  }
}
