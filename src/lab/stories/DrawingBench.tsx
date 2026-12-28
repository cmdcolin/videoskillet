import { useEffect, useState } from 'react'

import { LabDrawing } from '../../ui/LabDiagram'
import { useDeckB } from '../deckB'
import { onJolt } from '../jolt'
import styles from '../lab.module.css'
import { useMore } from '../more'
import { useReopened } from '../reopened'
import { anyTake } from '../shows'
import { benchFromHash, keepBench } from '../useHashState'

import type { ControlKey, Controls } from '../../core/controls'
import type { Engine } from '../../core/gpu/pipeline'
import type { LabReset } from '../../ui/LabDiagram'
import type { ReactNode } from 'react'

const same = (controls: Controls) => controls

const NONE: readonly ControlKey[] = []

// A second station on deck B, put there when the experiment opens on an empty
// deck B. Once there it is the lab's, and stays when the reader moves on.
export function useSecondStation(channel: number | undefined) {
  const deck = useDeckB()
  useEffect(() => {
    if (channel !== undefined && deck.spec === null)
      deck.set({ kind: 'station', channel, take: anyTake() })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])
}

type Bench = {
  engine: Engine
  name: string
  start: Controls
  // Buttons for what the story's pad, which has its own, leaves out.
  resets?: readonly LabReset[]
  second?: number
  // Controls the story takes as it finds them the first time it opens, so
  // what another experiment set on them stays. A link that sets one wins.
  keeps?: readonly ControlKey[]
  adapt?: (controls: Controls) => Controls
  children: ReactNode
}

// A story that is one of the app's diagrams, with a second station on the B
// input when `second` names one.
export function DrawingBench({
  engine,
  name,
  start,
  resets,
  second,
  keeps = NONE,
  adapt = same,
  children,
}: Bench) {
  const more = useMore()
  const reopened = useReopened()
  const [from] = useState(() => {
    const live = engine.getControls()
    if (reopened) return live
    const linked = benchFromHash(start)
    const found = keeps.filter(key => linked[key] === start[key])
    return found.length === 0
      ? linked
      : { ...linked, ...Object.fromEntries(found.map(key => [key, live[key]])) }
  })
  useSecondStation(second)

  useEffect(() => {
    engine.applyControls(adapt(from))
    engine.setModSlots([])
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])

  return (
    <div className={styles.drawing}>
      <LabDrawing
        name={name}
        start={start}
        from={from}
        resets={more ? resets : []}
        jolts={onJolt}
        onChange={controls => {
          engine.applyControls(adapt(controls))
          keepBench(start, controls)
        }}
      >
        {children}
      </LabDrawing>
    </div>
  )
}
