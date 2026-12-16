import { clamp } from '../math'

// The descrambler box hears its key on a narrow receiver tuned to the sound
// carrier, 4.5 MHz above the picture carrier. Within the receiver's flat top
// it hears every pulse. Further off, the key's level falls along the skirt
// toward the pulse detector's threshold, so a growing share of pulses go
// unheard, until none are heard at all.
export const SOUND_CARRIER_MHZ = 4.5
export const KEY_FLAT_KHZ = 40
export const KEY_LOST_KHZ = 200

/** The share of key pulses a receiver `detuneKHz` off the sound carrier misses. */
export const keyMiss = (detuneKHz: number): number => {
  const t = clamp(
    (Math.abs(detuneKHz) - KEY_FLAT_KHZ) / (KEY_LOST_KHZ - KEY_FLAT_KHZ),
    0,
    1,
  )
  return t * t * (3 - 2 * t)
}
