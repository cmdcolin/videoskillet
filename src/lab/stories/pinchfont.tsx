import { useEffect, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { ChyronBends, LabDrawing } from '../../ui/LabDiagram'
import { useBroadcast } from '../broadcast'
import { between, either, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { BROADCAST } from '../looks'
import { benchFromHash, keepBench, useHashState } from '../useHashState'

import type { ControlKey } from '../../core/controls'
import type { LabReset } from '../../ui/LabDiagram'
import type { Codec } from '../hashParams'
import type { StoryProps } from '../story'

const STATION = 2
const WORDS = 'SATURDAY MORNING'
const MAX_WORDS = 20

const CAPTION: Codec<string> = {
  read: text => text.slice(0, MAX_WORDS),
  write: text => text,
}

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

const SETUP: readonly ControlKey[] = [
  'cgMix',
  'cgFill',
  'cgX',
  'cgY',
  'cgScale',
  'cgEdgeX',
  'cgEdgeY',
]

const RESETS: readonly LabReset[] = [
  {
    label: 'all lines',
    keys: ['cgPageAddr', 'cgRomAddr', 'cgRomData', 'cgRomCross'],
  },
]

const counterSlipped = () => ({
  cgRomSlip: either() * between(1, 3),
  cgRomLineSlip: either() * between(0.03, 0.1),
})

export function PinchfontPanel({ engine, showPicture, onWhack }: StoryProps) {
  useBroadcast(engine, STATION, showPicture)
  useJolt({ engine, onWhack }, counterSlipped)

  const [words, setWords] = useHashState('caption', CAPTION, WORDS)
  const [from] = useState(() => benchFromHash(START))

  useEffect(() => {
    engine.applyControls(from)
    engine.setModSlots([])
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])

  useEffect(() => {
    engine.setCaption(words)
    return () => engine.setCaption('')
  }, [engine, words])

  return (
    <div className={styles.drawing}>
      <label className={styles.caption}>
        Caption
        <input
          type="text"
          value={words}
          maxLength={MAX_WORDS}
          spellCheck={false}
          onChange={e => setWords(e.currentTarget.value)}
        />
      </label>
      <LabDrawing
        name="pinchfont"
        start={START}
        from={from}
        resets={RESETS}
        setup={SETUP}
        onChange={controls => {
          engine.applyControls(controls)
          keepBench(START, controls)
        }}
      >
        <ChyronBends />
      </LabDrawing>
    </div>
  )
}
