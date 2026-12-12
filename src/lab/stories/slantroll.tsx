import { DEFAULT_CONTROLS } from '../../core/controls'
import { SyncBends } from '../../ui/LabDiagram'
import { BROADCAST } from '../looks'
import { DrawingPanel } from './DrawingPanel'

import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

const START = {
  ...DEFAULT_CONTROLS,
  ...BROADCAST.patch,
  hHold: 0.15,
  vHold: 0.15,
  syncBendUs: 7,
  hDetuneHz: 120,
  vFreqHz: 60.35,
  noiseIre: 2,
}

const RESETS: readonly LabReset[] = [
  { label: 'line oscillator', keys: ['hDetuneHz'] },
  { label: 'field oscillator', keys: ['vFreqHz'] },
]

export const SlantrollPanel = (props: StoryProps) => (
  <DrawingPanel {...props} name="slantroll" start={START} resets={RESETS}>
    <SyncBends />
  </DrawingPanel>
)
