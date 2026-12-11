import { DEFAULT_CONTROLS } from '../../core/controls'
import { EnhancerBends } from '../../ui/LabDiagram'
import { DrawingPanel } from './DrawingPanel'

import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

const START = {
  ...DEFAULT_CONTROLS,
  enhPeakMHz: 2.2,
  enhPeakQ: 0.7,
  enhPeakBoost: 0.6,
  enhDroopUs: 120,
  enhLoopGain: 0.6,
  enhLoopUs: 7,
  chromaGain: 1.4,
  noiseIre: 1.5,
}

const RESETS: readonly LabReset[] = [
  { label: 'peaking', keys: ['enhPeakMHz', 'enhPeakBoost'] },
  { label: 'regen', keys: ['enhPeakQ'] },
  { label: 'gate', keys: ['enhClampUs'] },
  { label: 'loop', keys: ['enhLoopGain'] },
]

export const EnhancerPanel = (props: StoryProps) => (
  <DrawingPanel {...props} name="enhancer" start={START} resets={RESETS}>
    <EnhancerBends />
  </DrawingPanel>
)
