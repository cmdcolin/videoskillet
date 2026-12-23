// Reads the picture on input A once a frame for the boxes that need to know
// what is in it: its backdrop, the level that cuts the subject out of it, the
// middle of the subject and the range of its light.

import { BoxKit } from './boxkit'
import subjectKeySrc from './shaders/subject_key.wgsl?raw'

export class SubjectKey {
  private kit: BoxKit
  private pl: GPUComputePipeline
  readonly buf: GPUBuffer

  constructor(device: GPUDevice, samp: GPUSampler) {
    this.kit = new BoxKit(device, samp, 'subject key', 4)
    this.pl = this.kit.pipeline('subject_key', subjectKeySrc)
    this.buf = this.kit.storage(64)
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
