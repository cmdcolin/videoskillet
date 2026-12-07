import { lookKnobs } from './looks'
import { LOOP_KEYS } from './Loops'

import type { Layers, Look } from './looks'

// The look part's reset clears every knob it shows and every knob no loop part
// shows, and leaves the loops' own knobs to their reset.
export const lookResetKeeps = (look: Look | null, layers: Layers) => {
  const shown = new Set<string>(lookKnobs(look, layers).map(def => def.key))
  return (key: string) => LOOP_KEYS.has(key) && !shown.has(key)
}
