import { personCut } from '../lab/cutout'
import { followCamera } from './tape'

import type { Camera, Layout } from './tape'

// A person key with no backing behind them: each laid frame of the camera goes
// to source B with the person in it as alpha, which the keyer takes on its
// external key input the way a switcher took a character generator's key wire.
export async function matteCamera(
  source: () => Camera | null,
  layout: () => Layout,
  onFrame: (canvas: OffscreenCanvas) => void,
  onFail: () => void,
) {
  const { canvas, cut, stop: release } = await personCut(onFrame, onFail)
  const laid = document.createElement('canvas')
  const halt = followCamera(source, layout, laid, () =>
    cut(laid, laid.width, laid.height),
  )
  const stop = () => {
    halt()
    release()
  }
  return { canvas, stop }
}

export type Matte = Awaited<ReturnType<typeof matteCamera>>
