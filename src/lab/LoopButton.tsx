import { useKeptCycle } from './cycling'
import { loopLabel, useLoopState } from './gestureLoop'
import styles from './lab.module.css'
import { useKicked } from './useKicked'

import type { Axles, Circle } from './cycle'
import type { GestureLoop, HandAt } from './gestureLoop'

// One button of a control that can move by itself, lit while it does.
export function MoveButton({
  label,
  of,
  title,
  state,
  onClick,
}: {
  label: string
  of: string
  title?: string
  state: 'idle' | 'recording' | 'playing'
  onClick: () => void
}) {
  const [verb, ...rest] = label.split(' ')
  return (
    <button
      type="button"
      className={styles.loopButton}
      aria-label={`${label} on the ${of}`}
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
