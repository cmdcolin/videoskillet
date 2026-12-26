import {
  use,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from 'react'

import { atRest, CONTROL_KEYS, DEFAULT_CONTROLS } from '../core/controls'
import { Listeners } from '../core/listeners'
import { clamp } from '../core/math'
import { faultDepth } from '../core/signal/fault'
import { BypassContext } from './bypass'
import { SLIDER_BY_KEY, snapToStep } from './controls'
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

export { Button } from './Button'
export { ChromaKeyBends } from './ChromaKeyBench'
export { ChyronBends } from './ChyronDiagram'
export { hueColour } from './hueKey'
export { ClipLeadsDrawing as ClipLeadsBends } from './ClipLeadsDiagram'
export { CochannelBends } from './CochannelDiagram'
export { DescramblerDiagram as DescramblerBends } from './DescramblerDiagram'
export { FeedContactBends, FeedPlugBends } from './FeedCableDiagram'
export { SyncBends } from './SyncDiagram'
// The app's segmented choice and lone switch, so every toggle in the lab is the
// panel's own.
export { ToggleButton, ToggleButtonGroup } from './ToggleButtonGroup'
export { MenuItem, Popover } from './Popover'
// The panel's names for a routing's two ends.
export { sourceLabel, targetLabel } from './modSlots'
// How the panel tells a finger from a mouse, and lets a swipe past a fader.
export { useMediaQuery } from './useMediaQuery'
export { useTouchTrack } from './useTouchTrack'
// Filming the canvas with its sound, and handing the file or a link on.
export { useCapture } from './useCapture'
export { canShare, copyLink, deliver, shareLink } from './deliver'
export { clockOf } from './format'

// A board from a hand-edited link, held to each control's slider range.
const inRange = (board: Controls) => {
  const held = { ...board }
  for (const [key, slider] of SLIDER_BY_KEY)
    held[key] = clamp(board[key], slider.min, slider.max)
  return held
}

const NONE = new Set<never>()
const nothing = () => {}

// A whack's jolt (lab/jolt.ts): the controls it carries toward `peak` and back
// over `frames` rendered frames, `frameMs` apart.
export interface Jolt {
  peak: Partial<Controls>
  frames: number
  frameMs: number
}

export type Jolts = (shake: (jolt: Jolt) => void) => () => void

// The drawing shows a jolt while the engine runs it. It carries the jolted
// controls from the board toward the peak and back on the engine's curve
// (signal/fault.ts), shows a control with named choices at the nearest one,
// and never writes the jolt to the board, so the link keeps the controls the
// reader set.
function bench(start: Controls) {
  const listeners = new Listeners()
  let board = start
  let shown = start
  let jolt: (Jolt & { at: number }) | null = null
  let tick = 0
  let onChange: (controls: Controls) => void = nothing
  const follow = (next: (controls: Controls) => void) => {
    onChange = next
  }
  const reshow = () => {
    const frame =
      jolt === null
        ? 0
        : Math.floor((performance.now() - jolt.at) / jolt.frameMs)
    if (jolt === null || frame >= jolt.frames) {
      jolt = null
      shown = board
      return
    }
    const depth = faultDepth(frame, jolt.frames, 0)
    const next = { ...board }
    for (const key of CONTROL_KEYS) {
      const to = jolt.peak[key]
      if (to === undefined) continue
      const at = board[key] + (to - board[key]) * depth
      const slider = SLIDER_BY_KEY.get(key)
      next[key] = slider?.choices ? snapToStep(slider, at) : at
    }
    shown = next
  }
  const step = () => {
    reshow()
    listeners.emit()
    tick = jolt === null ? 0 : requestAnimationFrame(step)
  }
  const shake = (next: Jolt) => {
    cancelAnimationFrame(tick)
    jolt = { ...next, at: performance.now() }
    step()
  }
  const stop = () => {
    cancelAnimationFrame(tick)
    jolt = null
  }
  const commit = (next: Controls) => {
    board = next
    reshow()
    listeners.emit()
    onChange(next)
  }
  // During a jolt a drawing builds a whole board from the jolted values it
  // read. A control it passes through unchanged keeps the board's value, so
  // the jolt never reaches the board.
  const unshaken = (next: Controls) => {
    if (shown === board) return next
    const kept = { ...next }
    for (const key of CONTROL_KEYS)
      if (kept[key] === shown[key]) kept[key] = board[key]
    return kept
  }
  const store: ControlStore = {
    subscribe: listeners.subscribe,
    get: () => shown,
  }
  const api: ControlsApi = {
    lockedValue: () => null,
    writeControl: (key, value) => commit({ ...board, [key]: value }),
    writeControls: next => commit(unshaken(next)),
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
    resetControl: key => commit({ ...board, [key]: start[key] }),
    resetSeconds: 0,
    beginHand: nothing,
    resetGroup: nothing,
    driftingGroups: NONE,
    driftMode: 'wander',
    toggleGroupDrift: nothing,
    landCard: nothing,
    startFault: () => undefined,
  }
  const settled: ControlStore = {
    subscribe: listeners.subscribe,
    get: () => board,
  }
  const listen = (jolts: Jolts) => {
    const quiet = jolts(shake)
    return () => {
      quiet()
      stop()
    }
  }
  return { store, settled, api, follow, listen }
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
    <LabChoice
      name={name}
      options={keys.map(key => key.label)}
      pressed={i => keys[i]!.speed === speed}
      onPick={i => {
        beginHand()
        writeControl(control, keys[i]!.speed)
      }}
    />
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
  focusOnly,
  onPick,
}: {
  name: string
  options: readonly string[]
  pressed: (index: number) => boolean
  focusOnly?: readonly number[]
  onPick: (index: number) => void
}) {
  return (
    <div className={own.choice}>
      <span className={own.keysName}>{name}</span>
      <ToggleButtonGroup
        label={name}
        options={[...options]}
        value={options.findIndex((_, i) => pressed(i))}
        focusOnly={focusOnly}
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
  of,
  disabled,
  onClick,
}: {
  label: string
  // What it resets, for a screen reader, where `label` leaves that to the
  // place the button stands in.
  of?: string
  disabled: boolean
  onClick: () => void
}) => (
  <button
    type="button"
    className={own.reset}
    aria-label={of === undefined ? undefined : `${label} ${of}`}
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
  jolts,
  onChange,
  children,
}: {
  name: string
  start: Controls
  from?: Controls
  resets?: readonly LabReset[]
  setup?: readonly ControlKey[]
  jolts?: Jolts
  onChange: (controls: Controls) => void
  children: ReactNode
}) {
  const [{ store, settled, api, follow, listen }] = useState(() =>
    bench(from === start ? start : inRange(from)),
  )
  useLayoutEffect(() => follow(onChange))
  useEffect(() => (jolts ? listen(jolts) : undefined), [listen, jolts])
  const board = useSyncExternalStore(settled.subscribe, settled.get)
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
      const now = settled.get()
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
    const next = { ...settled.get() }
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
