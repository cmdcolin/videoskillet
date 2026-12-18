import { createContext, useContext } from 'react'

// Whether an experiment is the one on screen. The others keep running behind
// it, and leave the address bar and the keyboard to it.
export const OnScreen = createContext(true)

export const useOnScreen = () => useContext(OnScreen)

// Whether an experiment was opened over others that were already running. A
// fader that takes the whole picture over alone starts part way up on top of
// them, so what is under it still shows.
export const Stacked = createContext(false)

export const useStacked = () => useContext(Stacked)

export const STACKED_AMOUNT = 0.5
