import { DEFAULT_CONTROLS } from '../../core/controls'
import { CopyGuardBends } from '../../ui/LabDiagram'
import { DrawingPanel } from './DrawingPanel'

import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

const START = {
  ...DEFAULT_CONTROLS,
  macrovision: 0.9,
  mvStripeDeg: 110,
  agc: 1,
  lumaMHz: 3,
  lumaPeak: 0.6,
  noiseIre: 2.5,
  colorUnderMix: 0.8,
}

const RESETS: readonly LabReset[] = [
  { label: 'pulses', keys: ['macrovision'] },
  { label: 'stripes', keys: ['mvStripeDeg'] },
]

export const CopyguardPanel = (props: StoryProps) => (
  <DrawingPanel {...props} name="copyguard" start={START} resets={RESETS}>
    <CopyGuardBends />
  </DrawingPanel>
)
