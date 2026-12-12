import { createContext } from 'react'

import type { ControlKey } from '../core/controls'

export type StageState = 'faulting' | 'bypassed' | 'stock'

// A drawing outside the panel has no rows to open, so a box there switches its
// stage out of the path and back instead.
export interface Bypass {
  state: (id: string, keys: readonly ControlKey[]) => StageState
  toggle: (id: string, keys: readonly ControlKey[]) => void
}

export const BypassContext = createContext<Bypass | null>(null)
