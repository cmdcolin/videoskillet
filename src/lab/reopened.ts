import { createContext, use } from 'react'

import { CONTROL_KEYS } from '../core/controls'

import type { ControlKey, Controls } from '../core/controls'

// Whether the experiment on screen was set up before and is opening again.
//
// Every experiment shares one board, so one that opens again shows the board as
// it stands: each knob is read off it, and a preset is lit only while the board
// still holds it. A panel that has lost its preset offers to put it back.
export const Reopened = createContext(false)

export const useReopened = () => use(Reopened)

// Wider than the six decimals a link rounds a control to.
const SLACK = 1e-3

// The colour and grain trims nearly every experiment sets for itself. A change
// to one of these leaves the preset's fault on the board.
const TRIMS: readonly ControlKey[] = ['chromaGain', 'crtSat', 'noiseIre']

// Whether the board still has the fault `patch` put on it, leaving out the
// trims and the controls the panel's own knobs turn.
export const holds = (
  board: Controls,
  patch: Partial<Controls>,
  except: readonly ControlKey[] = [],
) =>
  CONTROL_KEYS.every(key => {
    const value = patch[key]
    return (
      value === undefined ||
      TRIMS.includes(key) ||
      except.includes(key) ||
      Math.abs(board[key] - value) <= SLACK
    )
  })
