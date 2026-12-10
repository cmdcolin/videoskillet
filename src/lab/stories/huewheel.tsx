import { useEffect } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { LabDrawing, MixerLoopBends } from '../../ui/LabDiagram'
import { useBroadcast } from '../broadcast'
import styles from '../lab.module.css'

import type { StoryProps } from '../story'

const STATION = 2

const START = {
  ...DEFAULT_CONTROLS,
  cfbMix: 0.65,
  cfbGain: 1,
  cfbDelayUs: 0.085,
  cfbLines: -2,
  cfbFilterMHz: 2.6,
  cfbFilterQ: 0.55,
  cfbFilterBoost: 0.45,
  cfbGenlock: 1,
  chromaGain: 1.8,
  noiseIre: 1.5,
}

export function HuewheelPanel({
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
        name="huewheel"
        start={START}
        onChange={controls => engine.applyControls(controls)}
      >
        <MixerLoopBends />
      </LabDrawing>
    </div>
  )
}
