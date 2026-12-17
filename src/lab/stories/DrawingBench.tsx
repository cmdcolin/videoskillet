import { useEffect, useState } from 'react'

import { LabDrawing } from '../../ui/LabDiagram'
import { useSecondPicture } from '../broadcast'
import { ClipCredit } from '../footage'
import { onJolt } from '../jolt'
import styles from '../lab.module.css'
import { anyTake } from '../shows'
import { benchFromHash, keepBench } from '../useHashState'

import type { Controls } from '../../core/controls'
import type { Engine } from '../../core/gpu/pipeline'
import type { LabReset } from '../../ui/LabDiagram'
import type { ReactNode } from 'react'

const same = (controls: Controls) => controls

export function SecondPicture({
  engine,
  channel,
}: {
  engine: Engine
  channel: number
}) {
  const [take] = useState(anyTake)
  useSecondPicture(engine, channel, take)
  return <ClipCredit channel={channel} take={take} />
}

type Bench = {
  engine: Engine
  name: string
  start: Controls
  resets: readonly LabReset[]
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
  const [from] = useState(() => benchFromHash(start))

  useEffect(() => {
    engine.applyControls(adapt(from))
    engine.setModSlots([])
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])

  return (
    <div className={styles.drawing}>
      {second === undefined ? null : (
        <SecondPicture engine={engine} channel={second} />
      )}
      <LabDrawing
        name={name}
        start={start}
        from={from}
        resets={resets}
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
