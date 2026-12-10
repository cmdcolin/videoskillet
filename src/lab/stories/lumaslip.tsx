import { useEffect } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { FeedPlugBends, LabDrawing } from '../../ui/LabDiagram'
import { useBroadcast } from '../broadcast'
import styles from '../lab.module.css'

import type { StoryProps } from '../story'

const STATION = 2

// The lead half out of the jack: a dark picture under hot colour, on a set
// with its hold near the edge of lock.
const START = {
  ...DEFAULT_CONTROLS,
  aChromaPin: 0.5,
  chromaGain: 2.6,
  hHold: 0.15,
  noiseIre: 2,
}

export function LumaslipPanel({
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
        name="lumaslip"
        start={START}
        onChange={controls => engine.applyControls(controls)}
      >
        <FeedPlugBends />
      </LabDrawing>
    </div>
  )
}
