import { useEffect, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { wrapText } from '../../core/signal/captionwrap'
import { ChyronBends, LabDrawing } from '../../ui/LabDiagram'
import { useBroadcast } from '../broadcast'
import { between, either, onJolt, useJolt } from '../jolt'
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
// Twelve cells of six-sample dots fill most of the active line, so the caption
// goes up as a two-row lower third.
const ROW_CELLS = 12

const CAPTION: Codec<string> = {
  read: text => text.slice(0, MAX_WORDS),
  write: text => text,
}

const START = {
  ...DEFAULT_CONTROLS,
  ...BROADCAST.patch,
  cgMix: 1,
  cgY: 0.25,
  cgScale: 6,
  cgEdgeX: 6,
  cgEdgeY: 4,
  cgSat: 0.6,
  cgHueDeg: 165,
  cgFill: 75,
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
    label: 'Free all lines',
    again: 'Bend again',
    keys: ['cgPageAddr', 'cgRomAddr', 'cgRomData', 'cgRomCross'],
    to: { cgPageAddr: 0, cgRomAddr: 0, cgRomData: 0, cgRomCross: 0 },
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
    engine.setCaption(wrapText(words, ROW_CELLS).join('\n'))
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
        jolts={onJolt}
        onChange={controls => {
          engine.applyControls(controls)
          keepBench(START, controls)
        }}
      >
        <ChyronBends first="page bus" />
      </LabDrawing>
    </div>
  )
}
