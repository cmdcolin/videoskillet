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

export type Cutter = (
  video: HTMLVideoElement,
  onFrame: (canvas: OffscreenCanvas) => void,
  onFail: () => void,
) => Promise<() => void>

// The person in each frame of `video`, on a canvas whose alpha is the
// segmenter's confidence that a point is part of them. A keyer on its external
// key input cuts by that alpha, so the person needs no backing behind them.
// It segments at most once per NTSC frame, about 30 times a second, because
// that is all the set shows; a phone's display may run at 120 Hz.
// requestVideoFrameCallback would match the video's own frames, but Firefox
// fires it for a video outside the page at a fraction of the clip's rate. Some
// browsers open the model on the GPU and fail on the first frame, and the
// cutter then moves to the CPU.
export const cutOutPerson: Cutter = async (video, onFrame, onFail) => {
  let seg: ImageSegmenter | null = await segmenter()
  const canvas = new OffscreenCanvas(1, 1)
  const g = canvas2d(canvas)
  const paintMask = maskPainter()
  let last = 0
  let pending = 0
  let live = true
  const segment = (on: ImageSegmenter) => {
    last = Math.max(performance.now(), last + 1)
    on.segmentForVideo(video, last, result => {
      const person = result.confidenceMasks?.at(-1)
      if (person !== undefined) {
        const mask = paintMask(person)
        const scale = Math.min(1, MAX_WIDTH / video.videoWidth)
        const width = Math.round(video.videoWidth * scale)
        const height = Math.round(video.videoHeight * scale)
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width
          canvas.height = height
        }
        g.globalCompositeOperation = 'copy'
        g.drawImage(video, 0, 0, width, height)
        g.globalCompositeOperation = 'destination-in'
        g.drawImage(mask, 0, 0, canvas.width, canvas.height)
        g.globalCompositeOperation = 'source-over'
        onFrame(canvas)
      }
    })
  }
  let ran = -Infinity
  const frame = (now: number) => {
    if (
      seg !== null &&
      now - ran >= MIN_GAP_MS &&
      video.videoWidth > 0 &&
      video.readyState >= 2
    ) {
      ran = now
      try {
        segment(seg)
      } catch {
        seg.close()
        seg = null
        if (delegate === 'GPU')
          void reopened('CPU').then(next => {
            seg = next
          }, onFail)
        else {
          opened = null
          live = false
          onFail()
        }
      }
    }
    if (live) pending = requestAnimationFrame(frame)
  }
  pending = requestAnimationFrame(frame)
  return () => {
    live = false
    cancelAnimationFrame(pending)
  }
}
