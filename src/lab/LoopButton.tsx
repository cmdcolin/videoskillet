import { loopLabel, useLoopState } from './gestureLoop'
import styles from './lab.module.css'

import type { GestureLoop } from './gestureLoop'

// The recorder's one button, lit while it records or plays.
export function LoopButton({ loop, of }: { loop: GestureLoop; of: string }) {
  const state = useLoopState(loop)
  const [verb, ...rest] = loopLabel(state).split(' ')
  return (
    <button
      type="button"
      className={styles.loopButton}
      aria-label={`${loopLabel(state)} on the ${of}`}
      aria-pressed={state !== 'idle'}
      data-state={state}
      onClick={() => loop.toggle()}
    >
      {verb}
      <span className={styles.loopRest}> {rest.join(' ')}</span>
    </button>
  )
}
