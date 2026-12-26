import { useSyncExternalStore } from 'react'

import { CONTROL_KEYS } from '../core/controls'
import { ResetButton } from '../ui/LabDiagram'

import type { Controls } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'

// Puts back what a hand dragged over the picture. It shows once any of `home`'s
// controls has moved.
export function ResetPlace({
  engine,
  label,
  home,
  onReset,
}: {
  engine: Engine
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
  return (
    <ResetButton
      label={label}
      disabled={!away}
      onClick={() => {
        engine.applyControls(home)
        onReset?.()
      }}
    />
  )
}
