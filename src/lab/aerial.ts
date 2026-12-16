export interface Ears {
  left: number
  right: number
}

export const EARS_AT_REST: Ears = { left: -0.45, right: 0.3 }
export const EAR_LIMIT = 1.45

// How much of a tower's carrier the ears pass, as an amplitude from 1 on the
// pose that faces the tower down to almost nothing a full swing of the rods
// away. Steep enough that a pose between two towers can favour either one by
// tens of decibels, which is how a set rejects a transmitter on its channel.
export function catches(ears: Ears, tower: Ears) {
  const off = Math.hypot(ears.left - tower.left, ears.right - tower.right) / 1.6
  return Math.max(1 - 0.9 * off, 0.004) ** 3
}
