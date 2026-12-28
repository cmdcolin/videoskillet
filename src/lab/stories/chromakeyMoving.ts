import { numberCodec, readParamAs, slugCodec } from '../hashParams'
import { movingIn, SPINS, STILL } from './keySpins'

export const BACKING_HUE = 252

export const CLIP_WEDGE = 40

export const BORDER = {
  bKeyEdge: 1,
  bKeyEdgeUs: 0.5,
  bKeyEdgeY: 0.7,
  bKeyEdgeHueDeg: 167,
  bKeyEdgeSat: 0.6,
}

export const SPIN_CODEC = slugCodec(SPINS.map(s => s.slug))

export const SPEED_CODEC = numberCodec(0.25, 4)

export const CLIP_HOME = {
  hue: BACKING_HUE,
  width: CLIP_WEDGE,
  edge: BORDER.bKeyEdgeHueDeg,
}

// The wheel's spin, read off the address, for the link to the app.
export const chromakeyMoving = () =>
  movingIn(
    SPINS[readParamAs('spin', SPIN_CODEC, STILL)]!.slug,
    readParamAs('speed', SPEED_CODEC, 1),
    CLIP_HOME,
  )
