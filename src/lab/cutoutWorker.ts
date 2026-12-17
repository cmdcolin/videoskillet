import { ImageSegmenter } from '@mediapipe/tasks-vision'
// The module build of the runtime: a module worker has no importScripts, and
// this build is the one that sets ModuleFactory on the worker's global scope.
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url'

import { cutoutHost } from './cutoutHost'
import modelAssetPath from './selfie_segmenter.tflite?url'

import type { FromHost, ToHost } from './cutoutHost'

const host = cutoutHost(
  delegate =>
    ImageSegmenter.createFromOptions(
      { wasmLoaderPath, wasmBinaryPath },
      {
        // The GPU delegate needs a canvas of its own, and a worker has no
        // document to make one in.
        canvas: new OffscreenCanvas(1, 1),
        baseOptions: { modelAssetPath, delegate },
        runningMode: 'VIDEO',
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      },
    ),
  (message: FromHost, transfer: Transferable[] = []) =>
    self.postMessage(message, { transfer }),
)

self.addEventListener('message', (e: MessageEvent<ToHost>) => {
  void host(e.data)
})
