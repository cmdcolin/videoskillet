import { loopLabel, useLoopState } from './gestureLoop'
import styles from './lab.module.css'

import type { GestureLoop } from './gestureLoop'

// The recorder's one button, lit while it records or plays.
export function LoopButton({
  loop,
  of,
  idle = loopLabel('idle'),
}: {
  loop: GestureLoop
  of: string
  // What it says before a move is recorded.
  idle?: string
}) {
  const state = useLoopState(loop)
  const label = state === 'idle' ? idle : loopLabel(state)
  const [verb, ...rest] = label.split(' ')
  return (
    <button
      type="button"
      className={styles.loopButton}
      aria-label={`${label} on the ${of}`}
      aria-pressed={state !== 'idle'}
      data-state={state}
      onClick={() => loop.toggle()}
    >
      {verb}
      <span className={styles.loopRest}> {rest.join(' ')}</span>
    </button>
  )
}
