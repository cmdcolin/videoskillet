import { hearKicks } from '../kicks'
import { wobble } from '../looks'

import type { Engine } from '../../core/gpu/pipeline'
import type { Drums } from '../drumMachine'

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
// picture punches in.
export const kickStamp =
  (engine: Engine, drums: Pick<Drums, 'onBeat'>) => (heard: () => void) => {
    let struckOn = 0
    let recording = false
    let hold = 0
    const stopFrames = engine.audioState.onFrame(() => {
      if (!recording || engine.frameNo() === struckOn) return
      recording = false
      engine.applyControls({ cfbHold: hold })
    })
    const stopHearing = hearKicks(engine, drums.onBeat, () => {
      struckOn = engine.frameNo()
      heard()
      // A patch puts its own routings on the bay, so the punch is looked for
      // on every kick.
      if (!engine.getModSlots().some(slot => slot.id === PUNCH.id))
        engine.setModSlots([...engine.getModSlots(), PUNCH])
      if (!recording) hold = engine.getControls().cfbHold
      recording = true
      engine.applyControls({ cfbHold: 0 })
    })
    return () => {
      stopHearing()
      stopFrames()
      if (recording) engine.applyControls({ cfbHold: hold })
      engine.setModSlots(unpunched(engine))
    }
  }
