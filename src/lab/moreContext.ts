import { createContext, use } from 'react'

// Whether the page shows every control it has. It opens on the presets, up to
// three joysticks and the first few buttons to hold, and one button at the foot
// of the panel brings out the rest. A panel on its own shows everything.
export const MoreContext = createContext(true)

export const useMore = () => use(MoreContext)
