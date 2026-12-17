import { coverFit43 } from '../core/gpu/sources'
import { ACTIVE_HEIGHT, ACTIVE_WIDTH } from '../core/signal/constants'

import type { ImageSegmenter, MPMask } from '@mediapipe/tasks-vision'

export type Delegate = 'GPU' | 'CPU'
export type Segmenter = Pick<ImageSegmenter, 'segmentForVideo' | 'close'>
export type Frame = VideoFrame | ImageBitmap

export type ToHost = { id: number; frame: Frame }
export type FromHost =
  | { ready: true }
  | { failed: true }
  | { id: number; bitmap: ImageBitmap }
  | { id: number; dropped: true }

const canvas2d = (canvas: OffscreenCanvas) => {
  const g = canvas.getContext('2d')
  if (g === null) throw new Error('no 2D canvas for the person cutout')
  return g
}

const sizeOf = (frame: Frame): [number, number] =>
  'displayWidth' in frame
    ? [frame.displayWidth, frame.displayHeight]
    : [frame.width, frame.height]

// Lays the frame on `out` at the raster's size, cropped to 4:3 the way the
// engine crops source B, so the engine copies it to B with no staging, and
// cuts it by the segmenter's confidence that each point is part of a person.
function painter() {
  const out = new OffscreenCanvas(ACTIVE_WIDTH, ACTIVE_HEIGHT)
  const g = canvas2d(out)
  const mask = new OffscreenCanvas(1, 1)
  const mg = canvas2d(mask)
  let pixels = new ImageData(1, 1)
  return (frame: Frame, m: MPMask) => {
    if (mask.width !== m.width || mask.height !== m.height) {
      mask.width = m.width
      mask.height = m.height
      pixels = new ImageData(m.width, m.height)
    }
    const confidence = m.getAsFloat32Array()
    const d = pixels.data
    for (let i = 0; i < confidence.length; i++)
      d[i * 4 + 3] = confidence[i]! * 255
    mg.putImageData(pixels, 0, 0)
    const [w, h] = sizeOf(frame)
    const [sx, sy, sw, sh] = coverFit43(w, h)
    const kx = m.width / w
    const ky = m.height / h
    g.globalCompositeOperation = 'copy'
    g.drawImage(frame, sx, sy, sw, sh, 0, 0, ACTIVE_WIDTH, ACTIVE_HEIGHT)
    g.globalCompositeOperation = 'destination-in'
    g.drawImage(
      mask,
      sx * kx,
      sy * ky,
      sw * kx,
      sh * ky,
      0,
      0,
      ACTIVE_WIDTH,
      ACTIVE_HEIGHT,
    )
    return out.transferToImageBitmap()
  }
}

// The segmenter's side of the person cutout, which runs in a worker so its
// wait on the GPU stalls the worker and leaves the engine's thread alone.
// Some browsers open the model on the GPU and fail on the first frame; the
// frame is then dropped and the model reopens on the CPU. If the CPU fails as
// well, the page hears `failed` once and later frames are dropped.
export function cutoutHost(
  open: (on: Delegate) => Promise<Segmenter>,
  post: (message: FromHost, transfer?: Transferable[]) => void,
) {
  let delegate: Delegate = 'GPU'
  let failed = false
  const fail = () => {
    if (!failed) post({ failed: true })
    failed = true
    return null
  }
  const reopen = (on: Delegate) => {
    delegate = on
    return open(on)
  }
  let opened: Promise<Segmenter | null> = reopen('GPU').catch(() =>
    reopen('CPU'),
  )
  opened = opened.then(seg => {
    post({ ready: true })
    return seg
  }, fail)
  const paint = painter()
  // The segmenter rejects a timestamp that is not later than the one before.
  let stamped = 0
  return async ({ id, frame }: ToHost) => {
    const seg = await opened
    try {
      if (seg === null) {
        post({ id, dropped: true })
        return
      }
      stamped = Math.max(performance.now(), stamped + 1)
      const cut: ImageBitmap[] = []
      // A canvas that cannot draw the cut is no fault of the GPU, so it ends
      // the cutout rather than moving the model to the CPU.
      const fault = { unpainted: false }
      try {
        seg.segmentForVideo(frame, stamped, result => {
          const person = result.confidenceMasks?.at(-1)
          if (person !== undefined)
            try {
              cut.push(paint(frame, person))
            } catch {
              fault.unpainted = true
            }
        })
      } catch {
        try {
          seg.close()
        } catch {
          // The model is let go either way.
        }
        opened =
          delegate === 'GPU'
            ? reopen('CPU').catch(fail)
            : Promise.resolve(fail())
      }
      if (fault.unpainted) opened = Promise.resolve(fail())
      const bitmap = cut.at(0)
      if (bitmap === undefined) post({ id, dropped: true })
      else post({ id, bitmap }, [bitmap])
    } finally {
      frame.close()
    }
  }
}
