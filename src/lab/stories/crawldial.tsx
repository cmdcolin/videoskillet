import { useEffect } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { LabDrawing, RfTuningBends } from '../../ui/LabDiagram'
import { useBroadcast } from '../broadcast'
import styles from '../lab.module.css'
import { BROADCAST } from '../looks'

import type { StoryProps } from '../story'

const STATION = 2

const START = {
  ...DEFAULT_CONTROLS,
  ...BROADCAST.patch,
  rfMistuneMHz: 0.4,
}

export function CrawldialPanel({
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
        name="crawldial"
        start={START}
        onChange={controls => engine.applyControls(controls)}
      >
        <RfTuningBends />
      </LabDrawing>
    </div>
  )
}
