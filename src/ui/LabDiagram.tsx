import { use, useLayoutEffect, useState, useSyncExternalStore } from 'react'

import { atRest, CONTROL_KEYS, DEFAULT_CONTROLS } from '../core/controls'
import { Listeners } from '../core/listeners'
import { clamp } from '../core/math'
import { BypassContext } from './bypass'
import { SLIDER_BY_KEY } from './controls'
import {
  ControlsContext,
  ControlStoreContext,
  useControls,
  useControlValue,
  useControlsApi,
} from './ControlsContext'
import { BoxScope } from './diagram'
import styles from './Diagram.module.css'
import own from './LabDiagram.module.css'
import handles from './PlotHandle.module.css'
import { ToggleButtonGroup } from './ToggleButtonGroup'

import type { ControlKey, Controls } from '../core/controls'
import type { Bypass } from './bypass'
import type { ControlsApi, ControlStore } from './ControlsContext'
import type { ReactNode } from 'react'

// The panel's drawings, mounted outside the app over a board of their own. The
// lab reaches the panel through this file alone. A drawing here has no rows
// under it and writes single controls, so everything else a control row would
// ask of the app is inert.

export { ChromaKeyBends } from './ChromaKeyBench'
export { ChyronBends } from './ChyronDiagram'
export { ClipLeadsDrawing as ClipLeadsBends } from './ClipLeadsDiagram'
export { FeedContactBends, FeedPlugBends } from './FeedCableDiagram'
export { LapLadder } from './LapLadder'
export { SyncBends } from './SyncDiagram'

// A board from a hand-edited link, held to each control's slider range.
const inRange = (board: Controls) => {
  const held = { ...board }
  for (const [key, slider] of SLIDER_BY_KEY)
    held[key] = clamp(board[key], slider.min, slider.max)
  return held
}

const NONE = new Set<never>()
const nothing = () => {}

function bench(start: Controls) {
  const listeners = new Listeners()
  let board = start
  let onChange: (controls: Controls) => void = nothing
  const follow = (next: (controls: Controls) => void) => {
    onChange = next
  }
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
    resetControl: key => write({ ...board, [key]: start[key] }),
    resetSeconds: 0,
    beginHand: nothing,
    resetGroup: nothing,
    driftingGroups: NONE,
    driftMode: 'wander',
    toggleGroupDrift: nothing,
    landCard: nothing,
    startFault: () => undefined,
  }
  return { store, api, follow }
}

// A reset puts its keys back where the story started them. One given `to`
// frees its keys to those values, and its button then reads `again` and puts
// back the values it freed.
export interface LabReset {
  label: string
  keys: readonly ControlKey[]
  to?: Partial<Controls>
  again?: string
}

const ResetIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" />
  </svg>
)

export interface TapeKey {
  label: string
  speed: number
}

export function TapeKeys({
  name,
  control,
  keys,
}: {
  name: string
  control: ControlKey
  keys: readonly TapeKey[]
}) {
  const speed = useControlValue(control)
  const { beginHand, writeControl } = useControlsApi()
  return (
    <div className={own.resets} role="group" aria-label={name}>
      <span className={own.keysName}>{name}</span>
      {keys.map(key => (
        <button
          key={key.label}
          type="button"
          className={own.reset}
          aria-pressed={speed === key.speed}
          onClick={() => {
            beginHand()
            writeControl(control, key.speed)
          }}
        >
          {key.label}
        </button>
      ))}
    </div>
  )
}

export interface LabOption {
  label: string
  patch: Partial<Controls>
}

const usePatchBench = () => {
  const store = use(ControlStoreContext)
  const { writeControls } = useControlsApi()
  return (patch: Partial<Controls>) =>
    writeControls({ ...store.get(), ...patch })
}

export function PatchBench({
  children,
}: {
  children: (
    patch: (patch: Partial<Controls>) => void,
    board: Controls,
  ) => ReactNode
}) {
  return children(usePatchBench(), useControls())
}

// A row of equal choices in the drawings' pill style, for lab code to drive.
export function LabChoice({
  name,
  options,
  pressed,
  onPick,
}: {
  name: string
  options: readonly string[]
  pressed: (index: number) => boolean
  onPick: (index: number) => void
}) {
  return (
    <div className={own.choice}>
      <span className={own.keysName}>{name}</span>
      <ToggleButtonGroup
        label={name}
        options={[...options]}
        value={options.findIndex((_, i) => pressed(i))}
        onChange={onPick}
      />
    </div>
  )
}

export function LabSwitch({
  name,
  options,
  by = CONTROL_KEYS,
  onPick,
}: {
  name: string
  options: readonly LabOption[]
  by?: readonly ControlKey[]
  onPick?: (index: number) => void
}) {
  const board = useControls()
  const patchBench = usePatchBench()
  return (
    <LabChoice
      name={name}
      options={options.map(o => o.label)}
      pressed={i =>
        by.every(key => {
          const want = options[i]!.patch[key]
          return want === undefined || want === board[key]
        })
      }
      onPick={i => {
        patchBench(options[i]!.patch)
        onPick?.(i)
      }}
    />
  )
}

export const ResetButton = ({
  label,
  disabled,
  onClick,
}: {
  label: string
  disabled: boolean
  onClick: () => void
}) => (
  <button
    type="button"
    className={own.reset}
    disabled={disabled}
    onClick={onClick}
  >
    <ResetIcon />
    {label}
  </button>
)

export function LabDrawing({
  name,
  start,
  from = start,
  resets = [],
  setup = [],
  onChange,
  children,
}: {
  name: string
  start: Controls
  from?: Controls
  resets?: readonly LabReset[]
  setup?: readonly ControlKey[]
  onChange: (controls: Controls) => void
  children: ReactNode
}) {
  const [{ store, api, follow }] = useState(() =>
    bench(from === start ? start : inRange(from)),
  )
  useLayoutEffect(() => follow(onChange))
  const board = useSyncExternalStore(store.subscribe, store.get)
  const [touched, setTouched] = useState(false)
  const [held, setHeld] = useState<ReadonlyMap<string, Controls>>(
    () => new Map(),
  )
  const faults = (keys: readonly ControlKey[]) =>
    keys.filter(key => !setup.includes(key))
  const atStock = (keys: readonly ControlKey[]) =>
    faults(keys).every(key => atRest(board[key], key))
  const bypass: Bypass = {
    state: (id, keys) =>
      !atStock(keys) ? 'faulting' : held.has(id) ? 'bypassed' : 'stock',
    toggle: (id, all) => {
      const keys = faults(all)
      const now = store.get()
      const saved = held.get(id)
      const next = { ...now }
      const rest = new Map(held)
      if (saved && atStock(keys)) {
        for (const key of keys) next[key] = saved[key]
        rest.delete(id)
      } else {
        for (const key of keys) next[key] = DEFAULT_CONTROLS[key]
        rest.set(id, now)
      }
      setHeld(rest)
      api.writeControls(next)
    },
  }
  const [freed, setFreed] = useState<ReadonlyMap<string, Controls>>(
    () => new Map(),
  )
  const restore = (keys: readonly ControlKey[]) => {
    const next = { ...store.get() }
    for (const key of keys) next[key] = start[key]
    api.writeControls(next)
  }
  const isFree = ({ keys, to = {} }: LabReset) =>
    keys.every(key => board[key] === (to[key] ?? DEFAULT_CONTROLS[key]))
  const flip = (reset: LabReset) => {
    const now = store.get()
    const next = { ...now }
    const rest = new Map(freed)
    if (isFree(reset)) {
      const saved = freed.get(reset.label) ?? start
      for (const key of reset.keys) next[key] = saved[key]
      rest.delete(reset.label)
    } else {
      for (const key of reset.keys)
        next[key] = reset.to?.[key] ?? DEFAULT_CONTROLS[key]
      rest.set(reset.label, now)
    }
    setFreed(rest)
    api.writeControls(next)
  }
  return (
    <div
      className={
        touched ? styles.bench : `${styles.bench} ${handles.untouched}`
      }
      onPointerDownCapture={() => setTouched(true)}
      onKeyDownCapture={() => setTouched(true)}
    >
      <ControlStoreContext value={store}>
        <ControlsContext value={api}>
          <BypassContext value={bypass}>
            <BoxScope value={name}>{children}</BoxScope>
          </BypassContext>
        </ControlsContext>
      </ControlStoreContext>
      {resets.length === 0 ? null : (
        <div className={own.resets}>
          {resets.map(reset =>
            reset.to === undefined ? (
              <ResetButton
                key={reset.label}
                label={`Reset ${reset.label}`}
                disabled={reset.keys.every(key => board[key] === start[key])}
                onClick={() => restore(reset.keys)}
              />
            ) : (
              <ResetButton
                key={reset.label}
                label={
                  isFree(reset) ? (reset.again ?? reset.label) : reset.label
                }
                disabled={false}
                onClick={() => flip(reset)}
              />
            ),
          )}
        </div>
      )}
    </div>
  )
}
