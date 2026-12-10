import { useEffect } from 'react'

import { LabDrawing } from '../../ui/LabDiagram'
import { useBroadcast } from '../broadcast'
import styles from '../lab.module.css'

import type { Controls } from '../../core/controls'
import type { StoryProps } from '../story'
import type { ReactNode } from 'react'

const CARTOONS = 2

// A story that is one of the app's diagrams over a cartoon.
export function DrawingPanel({
  engine,
  showPicture,
  showPortrait,
  name,
  start,
  children,
}: StoryProps & { name: string; start: Controls; children: ReactNode }) {
  useBroadcast(engine, CARTOONS, showPicture, showPortrait)

  useEffect(() => {
    engine.applyControls(start)
    engine.setModSlots([])
  }, [engine, start])

  return (
    <div className={styles.drawing}>
      <LabDrawing
        name={name}
        start={start}
        onChange={controls => engine.applyControls(controls)}
      >
        {children}
      </LabDrawing>
    </div>
  )
}
