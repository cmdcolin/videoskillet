import { useState } from 'react'

import { DEFAULT_CONTROLS } from '../core/controls'
import { Listeners } from '../core/listeners'
import { ControlsContext, ControlStoreContext } from './ControlsContext'
import { BoxScope } from './diagram'
import handles from './PlotHandle.module.css'

import type { Controls } from '../core/controls'
import type { ControlsApi, ControlStore } from './ControlsContext'
import type { ReactNode } from 'react'

// The panel's drawings, mounted outside the app over a board of their own. The
// lab reaches the panel through this file alone. A drawing here has no rows
// under it and writes single controls, so everything else a control row would
// ask of the app is inert.

export { ChyronBends } from './ChyronDiagram'
export { DeflectionBends } from './DeflectionDiagram'
export { FeedPlugBends } from './FeedCableDiagram'
export { GhostBends } from './LeakDiagram'
export { MixerLoopBends } from './MixerLoopDiagram'
export { RfTuningBends } from './RfDiagram'
export { SyncBends } from './SyncDiagram'
export { TrackingBends } from './VhsDiagram'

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

export function LabDrawing({
  name,
  start,
  onChange,
  children,
}: {
  name: string
  start: Controls
  onChange: (controls: Controls) => void
  children: ReactNode
}) {
  const [{ store, api }] = useState(() => bench(start, onChange))
  const [touched, setTouched] = useState(false)
  return (
    <div
      className={touched ? undefined : handles.untouched}
      onPointerDownCapture={() => setTouched(true)}
      onKeyDownCapture={() => setTouched(true)}
    >
      <ControlStoreContext value={store}>
        <ControlsContext value={api}>
          <BoxScope value={name}>{children}</BoxScope>
        </ControlsContext>
      </ControlStoreContext>
    </div>
  )
}
