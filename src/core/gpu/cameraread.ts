// The presented picture off the GPU as YUYV, for a virtual camera or another
// program that takes packed 4:2:2.
//
// FrameRead hands a recorder an RGBA VideoFrame at the window's size. A camera
// wants neither: it reads YUYV, usually at 720p, and every byte the page holds
// has to be copied again to reach the program that writes the camera. So a
// compute pass scales and packs the picture inside the frame's own submit, and
// the sink gets the mapped bytes themselves, at two bytes a pixel and with no
// row padding. At 1280x720 that is 1.8 MB, where FrameRead's frame at
// 1920x1080 is 8.3 MB.
//
// The pool works the way FrameRead's does: a frame that finds every buffer
// still in flight is skipped.

import cameraSrc from './shaders/camera.wgsl?raw'

const POOL = 3

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e))

export interface CameraSink {
  // One frame as YUYV, `width * 2` bytes a row, and when it was rendered
  // (performance.now()). The bytes are the mapped buffer, so they are valid
  // only until the call returns: a sink that keeps them copies them.
  frame: (bytes: Uint8Array, renderedAt: number) => void
  // Why a frame did not make it: the map was refused, or the sink threw.
  fail: (message: string) => void
}

type CameraDevice = Pick<
  GPUDevice,
  | 'createBuffer'
  | 'createShaderModule'
  | 'createComputePipeline'
  | 'createSampler'
  | 'createBindGroup'
>

export class CameraRead {
  readonly width: number
  readonly height: number
  private readonly staging: GPUBuffer[]
  private free: GPUBuffer[]
  private readonly packed: GPUBuffer
  private readonly size: number
  private pipeline: GPUComputePipeline | null = null
  private sampler: GPUSampler | null = null
  private closed = false

  // The width is rounded down to even, because a YUYV word holds two pixels.
  constructor(
    private readonly device: CameraDevice,
    width: number,
    height: number,
    private readonly sink: CameraSink,
  ) {
    this.width = Math.max(2, width & ~1)
    this.height = Math.max(1, height)
    this.size = this.width * 2 * this.height
    this.packed = device.createBuffer({
      size: this.size,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    })
    this.staging = Array.from({ length: POOL }, () =>
      device.createBuffer({
        size: this.size,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
      }),
    )
    this.free = [...this.staging]
  }

  // Encode this frame's pack and copy if a buffer is spare. The buffer goes to
  // `flush` after the submit; null is a skipped frame.
  copy(
    enc: Pick<GPUCommandEncoder, 'beginComputePass' | 'copyBufferToBuffer'>,
    presented: GPUTexture,
  ): GPUBuffer | null {
    const buf = this.free.pop()
    if (buf === undefined) return null
    const pipeline = this.build()
    const pass = enc.beginComputePass()
    pass.setPipeline(pipeline)
    pass.setBindGroup(
      0,
      this.device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: presented.createView() },
          { binding: 1, resource: this.sampler ?? this.device.createSampler() },
          { binding: 2, resource: { buffer: this.packed } },
        ],
      }),
    )
    pass.dispatchWorkgroups(
      Math.ceil(this.width / 2 / 8),
      Math.ceil(this.height / 8),
    )
    pass.end()
    enc.copyBufferToBuffer(this.packed, 0, buf, 0, this.size)
    return buf
  }

  flush(buf: GPUBuffer, renderedAt: number): void {
    void buf.mapAsync(GPUMapMode.READ).then(
      () => {
        try {
          if (!this.closed) {
            this.sink.frame(new Uint8Array(buf.getMappedRange()), renderedAt)
          }
        } catch (e) {
          if (!this.closed) this.sink.fail(messageOf(e))
        } finally {
          if (!this.closed) {
            buf.unmap()
            this.free.push(buf)
          }
        }
      },
      (e: unknown) => {
        if (!this.closed) {
          this.free.push(buf)
          this.sink.fail(`map: ${messageOf(e)}`)
        }
      },
    )
  }

  private build(): GPUComputePipeline {
    if (this.pipeline !== null) return this.pipeline
    const d = this.device
    this.pipeline = d.createComputePipeline({
      layout: 'auto',
      compute: {
        module: d.createShaderModule({ code: cameraSrc }),
        entryPoint: 'camPack',
        constants: { camW: this.width, camH: this.height },
      },
    })
    this.sampler = d.createSampler({ magFilter: 'linear', minFilter: 'linear' })
    return this.pipeline
  }

  destroy(): void {
    this.closed = true
    for (const b of this.staging) b.destroy()
    this.packed.destroy()
  }
}
