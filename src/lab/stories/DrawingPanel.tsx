import { useEffect } from 'react'

import { LabDrawing } from '../../ui/LabDiagram'
import { useBroadcast, useSecondPicture } from '../broadcast'
import styles from '../lab.module.css'

import type { Controls } from '../../core/controls'
import type { Engine } from '../../core/gpu/pipeline'
import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'
import type { ReactNode } from 'react'

const CARTOONS = 2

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

// A story that is one of the app's diagrams over a cartoon, and over a second
// station on the B input when `second` names one.
export function DrawingPanel({
  engine,
  showPicture,
  showPortrait,
  name,
  start,
  resets,
  second,
  adapt = same,
  children,
}: StoryProps & {
  name: string
  start: Controls
  resets: readonly LabReset[]
  second?: number
  adapt?: (controls: Controls) => Controls
  children: ReactNode
}) {
  useBroadcast(engine, CARTOONS, showPicture, showPortrait)

  useEffect(() => {
    engine.applyControls(adapt(start))
    engine.setModSlots([])
  }, [engine, start, adapt])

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
