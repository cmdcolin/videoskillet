import { useEffect, useState } from 'react'

import { LabDrawing } from '../../ui/LabDiagram'
import { useDeckB } from '../deckB'
import { onJolt } from '../jolt'
import styles from '../lab.module.css'
import { useMore } from '../more'
import { useReopened } from '../reopened'
import { anyTake } from '../shows'
import { benchFromHash, keepBench } from '../useHashState'

import type { Controls } from '../../core/controls'
import type { Engine } from '../../core/gpu/pipeline'
import type { LabReset } from '../../ui/LabDiagram'
import type { ReactNode } from 'react'

const same = (controls: Controls) => controls

// A second station on deck B, put there when the experiment opens with deck B
// empty.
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
  adapt = same,
  children,
}: Bench) {
  const more = useMore()
  const reopened = useReopened()
  const [from] = useState(() =>
    reopened ? engine.getControls() : benchFromHash(start),
  )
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
