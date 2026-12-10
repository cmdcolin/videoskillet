import { useState } from 'react'

import { DEFAULT_CONTROLS } from '../core/controls'
import { Listeners } from '../core/listeners'
import { ChyronBends } from './ChyronDiagram'
import { ControlsContext, ControlStoreContext } from './ControlsContext'
import { BoxScope } from './diagram'

import type { Controls } from '../core/controls'
import type { ControlsApi, ControlStore } from './ControlsContext'

// The panel's chyron drawing, mounted outside the app over a board of its own.
// The lab reaches the panel through this file alone. The drawing writes single
// controls, so everything else a control row would ask of the app is inert.

const NONE = new Set<never>()
const nothing = () => {}

function bench(start: Controls, onChange: (controls: Controls) => void) {
  const listeners = new Listeners()
  let board = start
  const write = (next: Controls) => {
    board = next
    listeners.emit()
    onChange(next)
  }
  const store: ControlStore = {
    subscribe: listeners.subscribe,
    get: () => board,
  }
  const api: ControlsApi = {
    lockedValue: () => null,
    writeControl: (key, value) => write({ ...board, [key]: value }),
    writeControls: write,
    favorites: NONE,
    toggleFavorite: nothing,
    midiReady: false,
    bindLabel: () => null,
    armed: null,
    toggleArm: nothing,
    pickup: () => undefined,
    clockLive: false,
    syncLabel: () => null,
    cycleSync: nothing,
    mutateGroup: nothing,
    resetControl: key => write({ ...board, [key]: DEFAULT_CONTROLS[key] }),
    resetSeconds: 0,
    beginHand: nothing,
    resetGroup: nothing,
    driftingGroups: NONE,
    driftMode: 'wander',
    toggleGroupDrift: nothing,
    landCard: nothing,
    startFault: () => undefined,
  }
  return { store, api }
}

export function LabChyron({
  start,
  onChange,
}: {
  start: Controls
  onChange: (controls: Controls) => void
}) {
  const [{ store, api }] = useState(() => bench(start, onChange))
  return (
    <ControlStoreContext value={store}>
      <ControlsContext value={api}>
        <BoxScope value="lab chyron">
          <ChyronBends />
        </BoxScope>
      </ControlsContext>
    </ControlStoreContext>
  )
}
