// The last two seconds of slot A's picture, kept on the GPU so a beat can jump
// the picture back without a seek.
//
// A seek on the `<video>` decodes from the previous keyframe forward, which
// `scripts/loopseek.mjs` measured at 70 to 230ms on half of this repo's clips.
// A beat at 120 BPM is 500ms, so a seek on the kick freezes the picture for a
// good part of it. Reading an old frame out of this ring costs one bind group,
// whatever the clip's keyframes are, and it works on a camera too.
//
// The ring keeps recording the live picture while a rewind plays, so the
// picture returns to the present when the rewind ends and a rewind on every
// kick always has fresh frames to go back over.

import blitTexSrc from './shaders/blit_tex.wgsl?raw'

export const RING_SECONDS = 2
const RING_HZ = 30
const PERIOD_MS = 1000 / RING_HZ
export const RING_FRAMES = RING_SECONDS * RING_HZ
// compose resamples A to a 754-wide raster, so a ring frame this wide loses
// little, and 60 of them at 768x432 take 80 MB.
const RING_EDGE = 768

export interface Rewind {
  // How far back the picture jumps, in seconds.
  seconds: number
  // How many times that stretch plays before the picture returns to live.
  repeats?: number
  // Plays the stretch backwards from the present.
  reverse?: boolean
}

interface Playing {
  start: number
  end: number
  span: number
  repeats: number
  reverse: boolean
}

// Which ring frame to write and which to show, as a function of the clock.
// Kept apart from the textures so the timing is tested without a device.
export class RingClock {
  private stamps = new Float64Array(RING_FRAMES)
  private head = 0
  private count = 0
  private playing: Playing | null = null

  clear(): void {
    this.head = 0
    this.count = 0
    this.playing = null
  }

  private newest(): number {
    return this.stamps[(this.head + RING_FRAMES - 1) % RING_FRAMES]!
  }

  private oldest(): number {
    return this.stamps[(this.head + RING_FRAMES - this.count) % RING_FRAMES]!
  }

  // Starts a rewind from the frames recorded so far. A second call while one
  // plays starts again from the present.
  play(now: number, { seconds, repeats = 1, reverse = false }: Rewind): void {
    if (this.count < 2) return
    const span = Math.min(seconds * 1000, this.newest() - this.oldest())
    if (span < PERIOD_MS) return
    this.playing = {
      start: now,
      end: this.newest(),
      span,
      repeats: Math.max(1, repeats),
      reverse,
    }
  }

  // The ring slot to record this frame into, or null between recordings.
  record(now: number): number | null {
    if (this.count > 0) {
      const since = now - this.newest()
      // A clock that ran backwards is a take restarting.
      if (since < 0) this.clear()
      else if (since < PERIOD_MS - 1) return null
    }
    const at = this.head
    this.stamps[at] = now
    this.head = (at + 1) % RING_FRAMES
    this.count = Math.min(this.count + 1, RING_FRAMES)
    return at
  }

  // The ring slot to show this frame, or null for the live picture.
  show(now: number): number | null {
    const p = this.playing
    if (p === null) return null
    const t = now - p.start
    if (t < 0 || t >= p.span * p.repeats) {
      this.playing = null
      return null
    }
    const phase = t % p.span
    return this.at(p.reverse ? p.end - phase : p.end - p.span + phase)
  }

  // The ring slot holding the picture at `target` ms: the latest frame recorded
  // at or before it, or the oldest one left.
  at(target: number): number {
    // A take's clock steps in exact frames, so a target often lands on a stamp
    // and rounding puts it either side.
    const until = target + 1e-3
    let best = (this.head + RING_FRAMES - this.count) % RING_FRAMES
    for (let n = 0; n < this.count; n++) {
      const at = (this.head + RING_FRAMES - this.count + n) % RING_FRAMES
      if (this.stamps[at]! > until) break
      best = at
    }
    return best
  }
}

const ringSize = (w: number, h: number): [number, number] => {
  const s = Math.min(1, RING_EDGE / Math.max(w, h))
  return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))]
}

export class FrameRing {
  readonly clock = new RingClock()
  private device: GPUDevice
  private samp: GPUSampler
  private pl: GPUComputePipeline
  // One layer to a frame, so a shader can read several moments at once.
  private tex: GPUTexture | null = null
  private w = 0
  private h = 0

  constructor(device: GPUDevice, samp: GPUSampler) {
    this.device = device
    this.samp = samp
    this.pl = device.createComputePipeline({
      label: 'blit_tex',
      layout: 'auto',
      compute: {
        module: device.createShaderModule({
          label: 'blit_tex',
          code: blitTexSrc,
        }),
        entryPoint: 'blit_tex',
      },
    })
  }

  // Records slot A's picture when one is due, and returns the view compose
  // reads while a rewind plays, or null for the live picture. `srcW` and
  // `srcH` are slot A's texture size; a new size drops the recorded frames.
  step(
    enc: GPUCommandEncoder,
    src: GPUTextureView,
    srcW: number,
    srcH: number,
    now: number,
  ): GPUTextureView | null {
    const [w, h] = ringSize(srcW, srcH)
    if (w !== this.w || h !== this.h) {
      this.destroy()
      this.clock.clear()
      this.w = w
      this.h = h
    }
    this.tex ??= this.device.createTexture({
      label: 'frame ring',
      size: [w, h, RING_FRAMES],
      format: 'rgba8unorm',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING,
    })
    const tex = this.tex
    const layer = (n: number) =>
      tex.createView({
        dimension: '2d',
        baseArrayLayer: n,
        arrayLayerCount: 1,
      })
    const at = this.clock.record(now)
    if (at !== null) {
      const cp = enc.beginComputePass()
      cp.setPipeline(this.pl)
      cp.setBindGroup(
        0,
        this.device.createBindGroup({
          label: 'blit_tex',
          layout: this.pl.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: src },
            { binding: 1, resource: this.samp },
            { binding: 2, resource: layer(at) },
          ],
        }),
      )
      cp.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8))
      cp.end()
    }
    const shown = this.clock.show(now)
    return shown === null ? null : layer(shown)
  }

  // Every recorded frame, by the slots `clock.at` names. Only after a `step`.
  frames(): GPUTextureView {
    if (this.tex === null) throw new Error('the frame ring holds no frames')
    return this.tex.createView({ dimension: '2d-array' })
  }

  destroy(): void {
    this.tex?.destroy()
    this.tex = null
    this.w = 0
    this.h = 0
  }
}
