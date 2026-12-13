import { useEffect } from 'react'

import { LabDrawing } from '../../ui/LabDiagram'
import { useBroadcast, useSecondPicture } from '../broadcast'
import styles from '../lab.module.css'

import type { Controls, ModSlot } from '../../core/controls'
import type { Engine } from '../../core/gpu/pipeline'
import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'
import type { ReactNode } from 'react'

export const CARTOONS = 2

const same = (controls: Controls) => controls

function SecondPicture({
  engine,
  channel,
}: {
  engine: Engine
  channel: number
}) {
  useSecondPicture(engine, channel)
  return null
}

type Bench = {
  engine: Engine
  name: string
  start: Controls
  resets: readonly LabReset[]
  mod?: readonly ModSlot[]
  second?: number
  adapt?: (controls: Controls) => Controls
  children: ReactNode
}

// A story that is one of the app's diagrams over a cartoon, and over a second
// station on the B input when `second` names one.
export function DrawingPanel({
  showPicture,
  showPortrait,
  ...bench
}: StoryProps & Bench) {
  useBroadcast(bench.engine, CARTOONS, showPicture, showPortrait)
  return <DrawingBench {...bench} />
}

export function DrawingBench({
  engine,
  name,
  start,
  resets,
  mod = [],
  second,
  adapt = same,
  children,
}: Bench) {
  useEffect(() => {
    engine.applyControls(adapt(start))
    engine.setModSlots([...mod])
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
        resets={resets}
        onChange={controls => engine.applyControls(adapt(controls))}
      >
        {children}
      </LabDrawing>
    </div>
  )
}
