import { BAR } from '../core/signal/songscore'

import type { Score } from '../core/signal/songscore'

// How long after `bars` into the score its next kick sounds. The kick sounding
// there is behind it by up to a frame or two, and a steady loop comes round.
export const nextKickMs = (
  { kick, steps, stepSeconds }: Pick<Score, 'kick' | 'steps' | 'stepSeconds'>,
  bars: number,
) => {
  const at = bars * BAR
  const waits = kick
    .map(step => (((step - at) % steps) + steps) % steps)
    .filter(wait => wait > 0.5 && wait < steps - 0.5)
  return waits.length === 0 ? null : Math.min(...waits) * stepSeconds * 1000
}
