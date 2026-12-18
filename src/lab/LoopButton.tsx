import { loopLabel, useLoopState } from './gestureLoop'
import styles from './lab.module.css'

import type { GestureLoop } from './gestureLoop'

// The recorder's one button, lit while it records or plays.
export function LoopButton({ loop, of }: { loop: GestureLoop; of: string }) {
  const state = useLoopState(loop)
  return (
    <button
      type="button"
      className={styles.loopButton}
      aria-label={`${loopLabel(state)} on the ${of}`}
      aria-pressed={state !== 'idle'}
      data-state={state}
      onClick={() => loop.toggle()}
    >
      {loopLabel(state)}
    </button>
  )
}
