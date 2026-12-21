import { hear } from './songear'

self.addEventListener('message', (e: MessageEvent<Float32Array>) => {
  self.postMessage(hear(e.data), { transfer: [] })
})
