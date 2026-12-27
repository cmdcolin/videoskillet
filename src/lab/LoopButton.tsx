import { useKeptCycle } from './cycling'
import { loopLabel, useLoopState } from './gestureLoop'
import styles from './lab.module.css'
import { useKicked } from './useKicked'

import type { Axles, Circle } from './cycle'
import type { GestureLoop, HandAt } from './gestureLoop'
import type { usePresetCycle } from './usePresetCycle'

// One button of something that can move by itself, lit while it does. `of` names a
// control that shares the page with others like it.
export function MoveButton({
  label,
  of,
  title,
  state,
  onClick,
}: {
  label: string
  of?: string
  title?: string
  state: 'idle' | 'recording' | 'playing'
  onClick: () => void
}) {
  const [verb, ...rest] = label.split(' ')
  return (
    <button
      type="button"
      className={styles.loopButton}
      aria-label={of === undefined ? label : `${label} on the ${of}`}
      title={title}
      aria-pressed={state !== 'idle'}
      data-state={state}
      onClick={onClick}
    >
      {verb}
      {rest.length === 0 ? null : (
        <span className={styles.loopRest}> {rest.join(' ')}</span>
      )}
    </button>
  )
}

// The recorder's one button, lit while it records or plays.
export function LoopButton({ loop, of }: { loop: GestureLoop; of: string }) {
  const state = useLoopState(loop)
  const resting = state === 'idle' || state === 'cycling'
  return (
    <MoveButton
      label={loopLabel(state)}
      of={of}
      state={resting ? 'idle' : state}
      onClick={() => loop.toggle()}
    />
  )
}

// Sends the control round and round by itself, lit while it goes. While a sound
// plays, each kick throws it on.
export function CycleButton({
  loop,
  of,
  name = of,
  from,
  circle,
  axles,
}: {
  loop: GestureLoop
  of: string
  // What the page's address calls it, for one whose `of` changes.
  name?: string
  // Where the control stands, 0 to 1 along each axis.
  from: () => HandAt
  // The circle it takes, for a control that shows little round its middle.
  circle?: Circle
  // What it turns, for a control that turns the picture's own.
  axles?: Axles
}) {
  const cycle = () => loop.cycle(from(), circle)
  useKeptCycle(loop, name, cycle, axles)
  const cycling = useLoopState(loop) === 'cycling'
  useKicked(cycling, () => loop.kick())
  return (
    <MoveButton
      label={cycling ? 'Stop cycling' : 'Cycle'}
      of={of}
      title="Goes round by itself, and jumps on each kick while a sound plays"
      state={cycling ? 'playing' : 'idle'}
      onClick={cycle}
    />
  )
}

// Sends the page's presets round, one after another.
export function CyclePresets({
  cycle: { cycling, toggle },
}: {
  cycle: ReturnType<typeof usePresetCycle>
}) {
  return (
    <MoveButton
      label={cycling ? 'Stop cycling' : 'Cycle presets'}
      title="Goes to the next preset by itself, every two bars while a sound plays"
      state={cycling ? 'playing' : 'idle'}
      onClick={toggle}
    />
  )
}
