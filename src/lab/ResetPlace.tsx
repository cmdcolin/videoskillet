import { useSyncExternalStore } from 'react'

import { CONTROL_KEYS } from '../core/controls'
import { ResetButton } from '../ui/LabDiagram'
import { useLoopState } from './gestureLoop'
import styles from './lab.module.css'
import { CycleButton, LoopButton } from './LoopButton'
import { placeLoopFor } from './placeLoop'

import type { Controls } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'
import type { HandAt } from './gestureLoop'

// The buttons of what a hand drags over the picture: record a move, send it round
// and round, and put it back. Reset shows once any of `home`'s controls has
// moved.
export function ResetPlace({
  engine,
  of,
  from,
  label,
  home,
  onReset,
}: {
  engine: Engine
  // What the hand drags.
  of: string
  // Where it is, as a share of the picture, up from its foot.
  from: (board: Controls) => HandAt
  label: string
  home: Partial<Controls>
  onReset?: () => void
}) {
  const away = useSyncExternalStore(engine.subscribeControls, () => {
    const board = engine.getControls()
    return CONTROL_KEYS.some(
      key => Math.abs(board[key] - (home[key] ?? board[key])) > 1e-3,
    )
  })
  const loop = placeLoopFor(engine)
  const looping = useLoopState(loop) !== 'idle'
  return (
    <div className={styles.row}>
      <LoopButton loop={loop} of={of} />
      <CycleButton
        loop={loop}
        of={of}
        from={() => from(engine.getControls())}
      />
      <ResetButton
        label={label}
        disabled={!away && !looping}
        onClick={() => {
          loop.stop()
          engine.applyControls(home)
          onReset?.()
        }}
      />
    </div>
  )
}
