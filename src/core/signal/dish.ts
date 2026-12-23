import { SAMPLE_RATE } from './constants'

// The composite sent over a satellite link: frequency modulated, received
// through an IF filter and demodulated (shaders/dish.wgsl). Real links swing
// about 20 MHz. This one is walked at twice the raster's sample rate, which
// holds a swing of about half that, so the receiver's filter is scaled to match.
export const DISH_RATE = 2 * SAMPLE_RATE

// The pre-emphasis shelf, which lifts detail and colour above flat areas before
// they reach the modulator. Gains well below and well above its corner.
export const DISH_PRE_LO = 0.45
export const DISH_PRE_HI = 1.3
export const DISH_PRE_POLE = 1 - Math.exp((-2 * Math.PI * 0.6e6) / DISH_RATE)

// The level that sits on the carrier's own frequency, and the IRE either side of
// it that swings it by one deviation: sync tip to peak white is one either way.
export const DISH_MID = 30
export const DISH_SWING = 70

export interface DishKnobs {
  offMHz: number
  devMHz: number
  widthMHz: number
  snow: number
}

// The IF filter is a four-pole Butterworth about the frequency the receiver is
// tuned to, so half its width is its corner.
export const dishValues = (k: DishKnobs) => ({
  dishOff: (k.offMHz * 1e6) / DISH_RATE,
  dishDev: (k.devMHz * 1e6) / DISH_RATE,
  dishCorner: Math.tan((Math.PI * k.widthMHz * 0.5e6) / DISH_RATE),
  dishSnow: k.snow,
})
