import { createContext, use } from 'react'

// Whether the experiment on screen was set up before and is opening again, so
// it shows the board as it stands instead of its remembered settings.
export const Reopened = createContext(false)

export const useReopened = () => use(Reopened)
