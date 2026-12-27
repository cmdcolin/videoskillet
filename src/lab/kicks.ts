import type { Engine } from '../core/gpu/pipeline'
import type { ShotPlan } from '../core/signal/shot'
import type { Voice } from '../core/signal/songscore'

// Closer together than this, two hits are one kick heard twice.
const APART_MS = 120
// How far the hit envelope has to jump to be a new kick.
const RISE = 0.3

// Calls `heard` on each kick of the sound that is playing, before a frame is
// drawn, and hands back the way to stop. A loop played from its score calls each
// kick itself, on the frame that shows it. A microphone, a song with no score
// and the Bass hit key are heard a frame later, by the jump in the hit envelope.
export const hearKicks = (
  { audioState }: Pick<Engine, 'audioState'>,
  onBeat: (hear: (voice: Voice) => void) => () => void,
  heard: () => void,
) => {
  let last = audioState.hit
  let struckAt = -Infinity
  const strike = () => {
    const now = performance.now()
    if (now - struckAt < APART_MS) return
    struckAt = now
    heard()
  }
  const stopHearing = onBeat(voice => {
    if (voice === 'kick') strike()
  })
  const stopFrames = audioState.onFrame(() => {
    const { hit } = audioState
    if (hit - last > RISE) strike()
    last = hit
  })
  return () => {
    stopHearing()
    stopFrames()
  }
}

// The magnifier goes in and settles back in about a fifth of a second.
const PUNCH: ShotPlan = {
  slots: [
    {
      id: 1,
      target: 'crtZoom',
      source: 'trig',
      rateHz: 12,
      depth: 0.16 / (12 - 0.25),
      min: 0.25,
      max: 12,
    },
  ],
  setup: {},
  level: 1,
  switchKeys: new Set(),
  inert: () => false,
  yields: true,
}

// Punches the picture in once, unless the board already does that on the kick or a
// hit that a script played is still ringing.
export const punchIn = (engine: Pick<Engine, 'getModSlots' | 'playShot'>) => {
  const punches = engine
    .getModSlots()
    .some(slot => slot.target === 'crtZoom' && slot.source === 'hit')
  if (!punches) engine.playShot(PUNCH)
}
