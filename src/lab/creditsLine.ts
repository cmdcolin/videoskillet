import { createContext } from 'react'

// The line at the foot of the page's column that gathers every credit on the
// page: the set, the mallet, the photographed devices and the clips.
export const CreditsLine = createContext<HTMLElement | null>(null)
