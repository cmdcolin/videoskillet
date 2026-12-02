import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'

import modelAssetPath from './selfie_segmenter.tflite?url'
import { followCamera } from './tape'

import type { Camera, Layout } from './tape'
import type { ImageSegmenter, MPMask } from '@mediapipe/tasks-vision'

// A person key with no backing behind them. A segmenter finds the person in
// each frame of the camera, and the frame goes to source B with that matte as
// its alpha, which the keyer takes on its external key input the way a
// switcher took a character generator's key wire.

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

// One segmenter serves the page, since the runtime and model it loads are
// several megabytes. A phone whose WebGL will not run the model runs it on the
// CPU.
let opened: Promise<ImageSegmenter> | null = null
const segmenter = () =>
  (opened ??= openSegmenter('GPU')
    .catch(() => openSegmenter('CPU'))
    .catch((e: unknown) => {
      opened = null
      throw e
    }))

export interface Matte {
  canvas: OffscreenCanvas
  stop: () => void
}

// The person's confidence becomes alpha on a mask the size the model works
// at, which is drawn up to the picture's size and so arrives smoothed.
function maskPainter() {
  const mask = new OffscreenCanvas(1, 1)
  const g = mask.getContext('2d')
  if (g === null) throw new Error('no 2D canvas for the person key')
  let pixels = new ImageData(1, 1)
  return (m: MPMask) => {
    if (mask.width !== m.width || mask.height !== m.height) {
      mask.width = m.width
      mask.height = m.height
      pixels = new ImageData(m.width, m.height)
    }
    const conf = m.getAsFloat32Array()
    const d = pixels.data
    for (let i = 0; i < conf.length; i++) d[i * 4 + 3] = conf[i]! * 255
    g.putImageData(pixels, 0, 0)
    return mask
  }
}

// The camera laid out for B, keyed by the segmenter, handed to `onFrame` every
// frame on `canvas`.
export async function matteCamera(
  source: () => Camera | null,
  layout: () => Layout,
  onFrame: (canvas: OffscreenCanvas) => void,
): Promise<Matte> {
  const seg = await segmenter()
  const laid = document.createElement('canvas')
  const canvas = new OffscreenCanvas(1, 1)
  const g = canvas.getContext('2d')
  if (g === null) throw new Error('no 2D canvas for the person key')
  const paintMask = maskPainter()
  let last = 0
  const halt = followCamera(source, layout, laid, () => {
    last = Math.max(performance.now(), last + 1)
    seg.segmentForVideo(laid, last, result => {
      const person = result.confidenceMasks?.at(-1)
      if (person !== undefined) {
        const mask = paintMask(person)
        if (canvas.width !== laid.width || canvas.height !== laid.height) {
          canvas.width = laid.width
          canvas.height = laid.height
        }
        g.globalCompositeOperation = 'copy'
        g.drawImage(laid, 0, 0)
        g.globalCompositeOperation = 'destination-in'
        g.drawImage(mask, 0, 0, canvas.width, canvas.height)
        g.globalCompositeOperation = 'source-over'
      }
    })
    onFrame(canvas)
  })
  return { canvas, stop: halt }
}
