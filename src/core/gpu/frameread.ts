// The presented picture off the GPU for a recorder, without waiting for it.
//
// `new VideoFrame(canvas)` reads a WebGPU canvas synchronously, and Firefox
// Nightly spends 16-22 ms of main thread on it at a full-window canvas
// (1494x933), which is a whole frame at 48 Hz. Copying the swapchain texture
// into a mappable buffer inside the frame's own submit costs nothing to
// encode. The map lands 10-25 ms later, when building the VideoFrame is one
// memcpy, about 3 ms at that size (ADR 0013).
//
// The pool is the buzz readback's (buzzread.ts): a frame that finds every
// buffer still in flight is skipped, and the recorder keeps the frame before it
// up across the gap.
//
// The copy pads each row to 256 bytes, and Firefox Nightly ignores the
// `layout` stride a VideoFrame is built with: it reads rows at `width * 4`,
// so every row starts 168 bytes short of the last at 1494 wide and the picture
// shears into streaks. It also scales a wider coded frame to the encoder's
// size instead of cropping to `visibleRect`. So `flush` packs the rows into a
// tight buffer first, 0.5 ms at 1494x902, which the tighter VideoFrame copy
// wins back.

import rescaleSrc from './shaders/rescale.wgsl?raw'

const POOL = 3

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e))

export interface FrameSink {
  // Each frame that made it off the GPU, and when it was rendered
  // (performance.now()). The sink owns the frame and closes it.
  frame: (frame: VideoFrame, renderedAt: number) => void
  // Why a frame did not make it: the map was refused, or building or taking
  // the frame threw.
  fail: (message: string) => void
}

type ReadDevice = Pick<
  GPUDevice,
  | 'createBuffer'
  | 'createTexture'
  | 'createShaderModule'
  | 'createRenderPipeline'
  | 'createSampler'
  | 'createBindGroup'
>

export class FrameRead {
  private readonly staging: GPUBuffer[]
  private free: GPUBuffer[]
  private readonly stride: number
  private readonly packed: Uint8Array<ArrayBuffer> | null
  private closed = false
  private copied = false
  // A texture at the take's size and the pass that scales into it, built the
  // first time the canvas and the take disagree.
  private target: GPUTexture | null = null
  private rescale: GPURenderPipeline | null = null
  private sampler: GPUSampler | null = null

  constructor(
    private readonly device: ReadDevice,
    readonly width: number,
    readonly height: number,
    private readonly format: GPUTextureFormat,
    private readonly sink: FrameSink,
  ) {
    this.stride = Math.ceil((width * 4) / 256) * 256
    this.packed =
      this.stride === width * 4 ? null : new Uint8Array(width * 4 * height)
    this.staging = Array.from({ length: POOL }, () =>
      device.createBuffer({
        size: this.stride * height,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
      }),
    )
    this.free = [...this.staging]
  }

  // Encode this frame's copy if a buffer is spare. The buffer goes to `flush`
  // after the submit; null is a skipped frame.
  copy(
    enc: Pick<GPUCommandEncoder, 'copyTextureToBuffer' | 'beginRenderPass'>,
    presented: GPUTexture,
  ): GPUBuffer | null {
    const buf = this.free.pop()
    if (buf === undefined) return null
    this.copied = true
    const fits =
      presented.width === this.width && presented.height === this.height
    enc.copyTextureToBuffer(
      { texture: fits ? presented : this.scaled(enc, presented) },
      { buffer: buf, bytesPerRow: this.stride, rowsPerImage: this.height },
      [this.width, this.height],
    )
    return buf
  }

  get started(): boolean {
    return this.copied
  }

  // A refused map goes back to the pool like a failed frame does. Three of
  // them would otherwise empty it, and the take would get no frames and no
  // word of why.
  flush(buf: GPUBuffer, renderedAt: number): void {
    void buf
      .mapAsync(GPUMapMode.READ)
      .then(
        () => {
          if (!this.closed) this.sink.frame(this.frameOf(buf), renderedAt)
        },
        (e: unknown) => {
          if (!this.closed) {
            this.free.push(buf)
            this.sink.fail(`map: ${messageOf(e)}`)
          }
        },
      )
      .catch((e: unknown) => {
        console.error('frame readback failed', e)
        if (!this.closed) this.sink.fail(messageOf(e))
      })
  }

  // The buffer goes back to the pool whether or not the frame could be built,
  // or one failed VideoFrame would take a third of the pool with it for good.
  private frameOf(buf: GPUBuffer) {
    try {
      return new VideoFrame(this.tight(buf), {
        format: this.format === 'bgra8unorm' ? 'BGRX' : 'RGBX',
        codedWidth: this.width,
        codedHeight: this.height,
        timestamp: 0,
      })
    } finally {
      buf.unmap()
      this.free.push(buf)
    }
  }

  private tight(buf: GPUBuffer): Uint8Array {
    const mapped = new Uint8Array(buf.getMappedRange())
    const packed = this.packed
    if (packed === null) return mapped
    const row = this.width * 4
    for (let y = 0; y < this.height; y++) {
      const from = y * this.stride
      packed.set(mapped.subarray(from, from + row), y * row)
    }
    return packed
  }

  private scaled(
    enc: Pick<GPUCommandEncoder, 'beginRenderPass'>,
    presented: GPUTexture,
  ): GPUTexture {
    const d = this.device
    this.target ??= d.createTexture({
      size: [this.width, this.height],
      format: this.format,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    })
    if (this.rescale === null) {
      const module = d.createShaderModule({ code: rescaleSrc })
      this.rescale = d.createRenderPipeline({
        layout: 'auto',
        vertex: { module, entryPoint: 'rescaleVs' },
        fragment: {
          module,
          entryPoint: 'rescaleFs',
          targets: [{ format: this.format }],
        },
      })
      this.sampler = d.createSampler({
        magFilter: 'linear',
        minFilter: 'linear',
      })
    }
    const rp = enc.beginRenderPass({
      colorAttachments: [
        {
          view: this.target.createView(),
          loadOp: 'clear',
          storeOp: 'store',
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
        },
      ],
    })
    const fit = fitInside(presented, this)
    rp.setViewport(fit.x, fit.y, fit.width, fit.height, 0, 1)
    rp.setPipeline(this.rescale)
    rp.setBindGroup(
      0,
      d.createBindGroup({
        layout: this.rescale.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: presented.createView() },
          { binding: 1, resource: this.sampler ?? d.createSampler() },
        ],
      }),
    )
    rp.draw(3)
    rp.end()
    return this.target
  }

  destroy(): void {
    this.closed = true
    for (const b of this.staging) b.destroy()
    this.target?.destroy()
  }
}

// The picture scaled whole into the take, centred, with black beside or above
// it, so a resize mid-take changes the size of the picture and not its shape.
export function fitInside(
  src: { width: number; height: number },
  dst: { width: number; height: number },
) {
  const scale = Math.min(dst.width / src.width, dst.height / src.height)
  const width = Math.min(dst.width, src.width * scale)
  const height = Math.min(dst.height, src.height * scale)
  return {
    // Rounding can put either a hair below zero, which a viewport refuses.
    x: Math.max(0, (dst.width - width) / 2),
    y: Math.max(0, (dst.height - height) / 2),
    width,
    height,
  }
}
