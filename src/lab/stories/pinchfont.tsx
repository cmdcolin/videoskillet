import { useEffect } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { ChyronBends, LabDrawing } from '../../ui/LabDiagram'
import { useBroadcast } from '../broadcast'
import styles from '../lab.module.css'
import { BROADCAST } from '../looks'

import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

const STATION = 2
const WORDS = 'SATURDAY MORNING'

const START = {
  ...DEFAULT_CONTROLS,
  ...BROADCAST.patch,
  cgMix: 1,
  cgY: 0.5,
  cgScale: 4,
  cgEdgeX: 3,
  cgEdgeY: 2,
  cgSat: 0.45,
  cgHueDeg: 40,
  cgFill: 90,
  cgPageAddr: 2,
}

const RESETS: readonly LabReset[] = [
  {
    label: 'all lines',
    keys: ['cgPageAddr', 'cgRomAddr', 'cgRomData', 'cgRomCross'],
  },
]

export function PinchfontPanel({
  engine,
  showPicture,
  showPortrait,
}: StoryProps) {
  useBroadcast(engine, STATION, showPicture, showPortrait)

  useEffect(() => {
    engine.applyControls(START)
    engine.setModSlots([])
    engine.setCaption(WORDS)
    return () => engine.setCaption('')
  }, [engine])

  return (
    <div className={styles.drawing}>
      <LabDrawing
        name="pinchfont"
        start={START}
        resets={RESETS}
        onChange={controls => engine.applyControls(controls)}
      >
        <ChyronBends />
      </LabDrawing>
    </div>
  )
}
