// What is on the set right now, in numbers a script can react to: how bright
// the clip is, how much it moves, how long since it cut, and how loud the
// sound is. The clip is read at 32 by 18 before any effect, so a feedback loop
// on screen does not count as motion.

import type { Engine } from '../core/gpu/pipeline'
import type { Picture } from './useLabEngine'

export interface Watch {
  // Mean brightness of the clip, 0 to 1.
  brightness: number
  // How much the clip changed since the last look, 0 to 1.
  motion: number
  // Seconds since the clip last cut to a new shot.
  sinceCut: number
  // The sound's level and its onset envelope, 0 to about 1.
  level: number
  hit: number
}

const W = 32
const H = 18
const EVERY_MS = 80
// Measured on the lab's clips: the layout changes by up to 0.04 within a
// shot and by 0.08 to 0.16 across a cut.
const CUT = 0.07
const BX = 8
const BY = 4

// The frame's mean brightness in an 8 by 4 grid of blocks.
const blockMeans = (luma: Float32Array) => {
  const out = new Float32Array(BX * BY)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const b = Math.floor((y * BY) / H) * BX + Math.floor((x * BX) / W)
      out[b] = out[b]! + luma[y * W + x]!
    }
  const per = (W / BX) * (H / BY)
  for (let i = 0; i < out.length; i++) out[i] = out[i]! / per
  return out
}

let onSet: Picture | null = null

// Called with each picture the set shows.
export const watchPicture = (picture: Picture | null) => {
  onSet = picture
}

// The picture on A, whatever an experiment has made of it on the way.
export const pictureOnSet = () => onSet

export const ready = (picture: Picture) =>
  picture.kind === 'image' || picture.el.readyState >= 2

// What a 2D canvas draws a picture from.
export const drawable = (picture: Picture) =>
  picture.kind === 'image' ? picture.bitmap : picture.el

export function createWatcher(engine: Engine) {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d', { willReadFrequently: true })
  let last: Float32Array | null = null
  let lookedAt = -Infinity
  let cutAt = performance.now()
  let lastBlocks: Float32Array | null = null
  const seen = { brightness: 0, motion: 0 }

  const look = (now: number) => {
    if (g === null || onSet === null || !ready(onSet)) return
    let px: Uint8ClampedArray
    try {
      g.drawImage(drawable(onSet), 0, 0, W, H)
      px = g.getImageData(0, 0, W, H).data
    } catch {
      // A clip from a host that refuses to share its pixels.
      return
    }
    const luma = new Float32Array(W * H)
    let sum = 0
    for (let i = 0; i < luma.length; i++) {
      const y =
        (0.299 * px[i * 4]! + 0.587 * px[i * 4 + 1]! + 0.114 * px[i * 4 + 2]!) /
        255
      luma[i] = y
      sum += y
    }
    seen.brightness = sum / luma.length
    const blocks = blockMeans(luma)
    if (last !== null && lastBlocks !== null) {
      let diff = 0
      for (let i = 0; i < luma.length; i++)
        diff += Math.abs(luma[i]! - last[i]!)
      diff /= luma.length
      let layout = 0
      for (let i = 0; i < blocks.length; i++)
        layout += Math.abs(blocks[i]! - lastBlocks[i]!)
      layout /= blocks.length
      // A cut moves the light around the whole frame at once. Motion and
      // grain change pixels but leave the coarse layout where it was.
      if (layout > CUT) cutAt = now
      seen.motion = Math.min(1, diff * 6)
    }
    lastBlocks = blocks
    last = luma
  }

  return {
    read: (): Watch => {
      const now = performance.now()
      if (now - lookedAt >= EVERY_MS) {
        lookedAt = now
        look(now)
      }
      const audio = (engine as Partial<Pick<Engine, 'audioState'>>).audioState
      return {
        brightness: seen.brightness,
        motion: seen.motion,
        sinceCut: (now - cutAt) / 1000,
        level: audio?.level ?? 0,
        hit: audio?.hit ?? 0,
      }
    },
  }
}

const watchers = new WeakMap<Engine, ReturnType<typeof createWatcher>>()

// One watcher per engine, shared by the page and any experiment that reacts.
export const watcherOn = (engine: Engine) => {
  let w = watchers.get(engine)
  if (w === undefined) {
    w = createWatcher(engine)
    watchers.set(engine, w)
  }
  return w
}
