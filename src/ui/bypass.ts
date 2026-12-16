import { createContext, use } from 'react'

import { useMediaQuery } from './useMediaQuery'

import type { ControlKey } from '../core/controls'

export type StageState = 'faulting' | 'bypassed' | 'stock'

// A drawing outside the panel has no rows to open, so a box there switches its
// stage out of the path and back instead.
export interface Bypass {
  state: (id: string, keys: readonly ControlKey[]) => StageState
  toggle: (id: string, keys: readonly ControlKey[]) => void
}

export const BypassContext = createContext<Bypass | null>(null)

// A lab drawing on a phone leaves out the plots that only show a reading, so
// the parts the reader works draw larger. The panel keeps every plot.
export function useNarrowBench() {
  const bench = use(BypassContext) !== null
  return useMediaQuery('(max-width: 480px)') && bench
}
