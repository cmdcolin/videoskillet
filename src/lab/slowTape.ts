import { useMediaQuery } from '../ui/LabDiagram'

import type { Controls } from '../core/controls'

// A chewed tape shears every frame a different way, which flashes a third of the
// picture from four to eleven times a second. Three is the most that is safe to
// watch.
// For a reader whose system asks for less motion it plays in slow motion, and
// the flashing slows with it.
export const SLOW_TAPE: Partial<Controls> = { timeScale: 0.2 }

export const useSlowTape = () =>
  useMediaQuery('(prefers-reduced-motion: reduce)')
