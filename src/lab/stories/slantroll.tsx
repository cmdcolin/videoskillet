import { DEFAULT_CONTROLS } from '../../core/controls'
import { SyncBends } from '../../ui/LabDiagram'
import { between, either, useJolt } from '../jolt'
import { BROADCAST } from '../looks'
import { DrawingBench } from './DrawingBench'

import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

const START = {
  ...DEFAULT_CONTROLS,
  ...BROADCAST.patch,
  hHold: 0.15,
  vHold: 0.15,
  syncBendUs: 7,
  hDetuneHz: 120,
  vFreqHz: 60.9,
  noiseIre: 2,
}

const RESETS: readonly LabReset[] = [
  { label: 'line oscillator', keys: ['hDetuneHz'] },
  { label: 'field oscillator', keys: ['vFreqHz'] },
]

const RESEAT_FRAMES = 60

const reseated = () => ({
  hDetuneHz: DEFAULT_CONTROLS.hDetuneHz,
  vFreqHz: DEFAULT_CONTROLS.vFreqHz,
  hHold: 0.6,
  vHold: DEFAULT_CONTROLS.vHold,
  syncBendUs: either() * between(25, 40),
})

export function SlantrollPanel(props: StoryProps) {
  useJolt(props, reseated, RESEAT_FRAMES)
  return (
    <DrawingBench
      engine={props.engine}
      name="slantroll"
      start={START}
      resets={RESETS}
    >
      <SyncBends />
    </DrawingBench>
  )
}
