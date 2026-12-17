import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'

import modelAssetPath from './selfie_segmenter.tflite?url'

import type { ImageSegmenter, MPMask } from '@mediapipe/tasks-vision'

async function openSegmenter(delegate: 'GPU' | 'CPU') {
  const { ImageSegmenter } = await import('@mediapipe/tasks-vision')
  return ImageSegmenter.createFromOptions(
    { wasmLoaderPath, wasmBinaryPath },
    {
      baseOptions: { modelAssetPath, delegate },
      runningMode: 'VIDEO',
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    },
  )
}

const MAX_WIDTH = 960
const MIN_GAP_MS = 30

let delegate: 'GPU' | 'CPU' = 'GPU'
let opened: Promise<ImageSegmenter> | null = null
// The segmenter rejects a timestamp that is not later than the one before it,
// so every cut on the page counts from the same clock.
let stamped = 0

const reopened = (on: 'GPU' | 'CPU') => {
  delegate = on
  opened = openSegmenter(on).catch((e: unknown) => {
    opened = null
    throw e
  })
  return opened
}

const segmenter = () =>
  opened ?? reopened(delegate).catch(() => reopened('CPU'))

const canvas2d = (canvas: OffscreenCanvas) => {
  const g = canvas.getContext('2d')
  if (g === null) throw new Error('no 2D canvas for the person cutout')
  return g
}

function maskPainter() {
  const mask = new OffscreenCanvas(1, 1)
  const g = canvas2d(mask)
  let pixels = new ImageData(1, 1)
  return (m: MPMask) => {
    if (mask.width !== m.width || mask.height !== m.height) {
      mask.width = m.width
      mask.height = m.height
      pixels = new ImageData(m.width, m.height)
    }
    const confidence = m.getAsFloat32Array()
    const d = pixels.data
    for (let i = 0; i < confidence.length; i++)
      d[i * 4 + 3] = confidence[i]! * 255
    g.putImageData(pixels, 0, 0)
    return mask
  }
}

export type Frame = HTMLVideoElement | HTMLCanvasElement

// Cuts the person out of one frame at a time onto `canvas`, whose alpha is the
// segmenter's confidence that a point is part of them. A keyer on its external
// key input cuts by that alpha, so the person needs no backing behind them.
// One segmenter serves every cut on the page, because its runtime and model
// come to several megabytes. Some browsers open the model on the GPU and fail
// on the first frame, and the cut then moves to the CPU; if the CPU fails as
// well, `onFail` hears of it once and later frames are dropped. A cut comes at
// most once per NTSC frame, about 30 times a second, because that is all the
// set shows, and a phone's display may run at 120 Hz.
export async function personCut(
  onFrame: (canvas: OffscreenCanvas) => void,
  onFail: () => void,
) {
  let seg: ImageSegmenter | null = await segmenter()
  const canvas = new OffscreenCanvas(1, 1)
  const g = canvas2d(canvas)
  const paintMask = maskPainter()
  let ran = -Infinity
  const segment = (on: ImageSegmenter, frame: Frame, w: number, h: number) => {
    stamped = Math.max(performance.now(), stamped + 1)
    on.segmentForVideo(frame, stamped, result => {
      const person = result.confidenceMasks?.at(-1)
      if (person !== undefined) {
        const mask = paintMask(person)
        const scale = Math.min(1, MAX_WIDTH / w)
        const width = Math.round(w * scale)
        const height = Math.round(h * scale)
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width
          canvas.height = height
        }
        g.globalCompositeOperation = 'copy'
        g.drawImage(frame, 0, 0, width, height)
        g.globalCompositeOperation = 'destination-in'
        g.drawImage(mask, 0, 0, width, height)
        g.globalCompositeOperation = 'source-over'
        onFrame(canvas)
      }
    })
  }
  // Says whether the segmenter took the frame.
  const cut = (frame: Frame, width: number, height: number) => {
    const now = performance.now()
    if (seg === null || width === 0 || height === 0 || now - ran < MIN_GAP_MS)
      return false
    ran = now
    try {
      segment(seg, frame, width, height)
      return true
    } catch {
      seg.close()
      seg = null
      if (delegate === 'GPU')
        void reopened('CPU').then(next => {
          seg = next
        }, onFail)
      else {
        opened = null
        onFail()
      }
      return false
    }
  }
  return { canvas, cut }
}

export type Cutter = (
  video: HTMLVideoElement,
  onFrame: (canvas: OffscreenCanvas) => void,
  onFail: () => void,
) => Promise<() => void>

// The person in each frame of `video`, looked for on the display's frames.
// requestVideoFrameCallback would match the video's own frames, but Firefox
// fires it for a video outside the page at a fraction of the clip's rate. A
// paused video is cut once and left alone until it moves or takes a new
// source.
export const cutOutPerson: Cutter = async (video, onFrame, onFail) => {
  let live = true
  const { cut } = await personCut(onFrame, () => {
    live = false
    onFail()
  })
  let pending = 0
  let at = NaN
  const reload = () => {
    at = NaN
  }
  video.addEventListener('emptied', reload)
  const frame = () => {
    const moved = !video.paused || video.currentTime !== at
    if (
      video.readyState >= 2 &&
      !video.seeking &&
      moved &&
      cut(video, video.videoWidth, video.videoHeight)
    )
      at = video.currentTime
    if (live) pending = requestAnimationFrame(frame)
  }
  pending = requestAnimationFrame(frame)
  return () => {
    live = false
    video.removeEventListener('emptied', reload)
    cancelAnimationFrame(pending)
  }
}
