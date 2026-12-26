import { wobble } from '../looks'

import type { Engine } from '../../core/gpu/pipeline'
import type { Drums } from '../drumMachine'

// Closer together than this, two hits are one kick heard twice.
const APART_MS = 120
// How far the hit envelope has to jump to be a new kick.
const RISE = 0.3

// The magnifier goes in on each kick and settles back with the hit's envelope.
const ZOOM = [0.25, 12] as const
export const PUNCH = wobble(
  900,
  'crtZoom',
  'hit',
  1,
  0.16 / (ZOOM[1] - ZOOM[0]),
  ZOOM,
)

const unpunched = (engine: Engine) =>
  engine.getModSlots().filter(slot => slot.id !== PUNCH.id)

// Plays each kick of the sound on the picture: `heard` changes the board, the
// frame store records that same frame, so the kick leaves a ghost, and the
// picture punches in. A loop played from its score calls each kick on its own
// frame. A microphone, a song with no score and the Bass hit key are heard by
// the jump in the hit envelope.
export const kickStamp =
  (engine: Engine, drums: Pick<Drums, 'onBeat'>) => (heard: () => void) => {
    let last = engine.audioState.hit
    let struckAt = -Infinity
    let struckOn = 0
    let recording = false
    let hold = 0
    const strike = () => {
      const now = performance.now()
      if (now - struckAt < APART_MS) return
      struckAt = now
      struckOn = engine.frameNo()
      heard()
      // A patch puts its own routings on the bay, so the punch is looked for
      // on every kick.
      if (!engine.getModSlots().some(slot => slot.id === PUNCH.id))
        engine.setModSlots([...engine.getModSlots(), PUNCH])
      if (!recording) hold = engine.getControls().cfbHold
      recording = true
      engine.applyControls({ cfbHold: 0 })
    }
    const stopHearing = drums.onBeat(voice => {
      if (voice === 'kick') strike()
    })
    const stopFrames = engine.audioState.onFrame(() => {
      if (recording && engine.frameNo() !== struckOn) {
        recording = false
        engine.applyControls({ cfbHold: hold })
      }
      const { hit } = engine.audioState
      if (hit - last > RISE) strike()
      last = hit
    })
    return () => {
      stopHearing()
      stopFrames()
      if (recording) engine.applyControls({ cfbHold: hold })
      engine.setModSlots(unpunched(engine))
    }
  }
