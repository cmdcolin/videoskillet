import { createContext, use } from 'react'

import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../core/controls'

import type { ControlKey, Controls } from '../core/controls'

// Whether the experiment on screen is opening over a board from its address: a
// link, a reload, or a page the reader has come back to.
//
// It then shows the board as it stands: each knob is read off it, and a preset is
// lit only while the board still holds it. A panel that has lost its preset, as
// after a script changed the board, offers to put it back.
export const Reopened = createContext(false)

export const useReopened = () => use(Reopened)

// Wider than the six decimals a link rounds a control to.
const SLACK = 1e-3

// The colour and grain trims nearly every experiment sets for itself. A change
// to one of these leaves the preset's fault on the board.
const TRIMS: readonly ControlKey[] = ['chromaGain', 'crtSat', 'noiseIre']

// The frame store as it powers on. A preset that runs a loop through it needs the
// whole store.
export const STORE_AT_REST: Partial<Controls> = Object.fromEntries(
  CONTROL_KEYS.filter(key => key.startsWith('cfb')).map(key => [
    key,
    DEFAULT_CONTROLS[key],
  ]),
)

// Whether the board still has the fault `patch` put on it, leaving out the
// trims and the controls the panel's own knobs turn.
export const holds = (
  board: Controls,
  patch: Partial<Controls>,
  except: readonly ControlKey[] = [],
) => {
  const meant = patch.cfbMix ? { ...STORE_AT_REST, ...patch } : patch
  return CONTROL_KEYS.every(key => {
    const value = meant[key]
    return (
      value === undefined ||
      TRIMS.includes(key) ||
      except.includes(key) ||
      Math.abs(board[key] - value) <= SLACK
    )
  })
}
