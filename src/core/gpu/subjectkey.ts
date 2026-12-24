// Reads the picture on input A once a frame for the colour burst: its backdrop,
// the level that cuts the subject out of it and the middle of the subject.

import { BoxKit } from './boxkit'
import subjectKeySrc from './shaders/subject_key.wgsl?raw'

export class SubjectKey {
  private kit: BoxKit
  private pl: GPUComputePipeline
  readonly buf: GPUBuffer

  constructor(device: GPUDevice, samp: GPUSampler) {
    this.kit = new BoxKit(device, samp, 'subject key', 4)
    this.pl = this.kit.pipeline('subject_key', subjectKeySrc)
    this.buf = this.kit.storage(48)
  }

  step(enc: GPUCommandEncoder, src: GPUTextureView): void {
    const cp = enc.beginComputePass()
    this.kit.run(cp, this.pl, [src, this.kit.samp, { buffer: this.buf }], 1, 1)
    cp.end()
  }

  destroy(): void {
    this.kit.destroy()
  }
}
