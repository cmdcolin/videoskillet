import { useEffect } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { LabDrawing, SyncBends } from '../../ui/LabDiagram'
import { useBroadcast } from '../broadcast'
import styles from '../lab.module.css'
import { BROADCAST } from '../looks'

import type { StoryProps } from '../story'

const STATION = 2

const START = {
  ...DEFAULT_CONTROLS,
  ...BROADCAST.patch,
  hHold: 0.15,
  vHold: 0.15,
  syncBendUs: 7,
  noiseIre: 2,
}

export function SlantrollPanel({
  engine,
  showPicture,
  showPortrait,
}: StoryProps) {
  useBroadcast(engine, STATION, showPicture, showPortrait)

  useEffect(() => {
    engine.applyControls(START)
    engine.setModSlots([])
  }, [engine])

  return (
    <div className={styles.drawing}>
      <LabDrawing
        name="slantroll"
        start={START}
        onChange={controls => engine.applyControls(controls)}
      >
        <SyncBends />
      </LabDrawing>
    </div>
  )
}
