import { DEFAULT_CONTROLS } from '../../core/controls'
import { TrackingBends } from '../../ui/LabDiagram'
import { DrawingPanel } from './DrawingPanel'

import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

const START = {
  ...DEFAULT_CONTROLS,
  trackAmt: 0.65,
  trackPos: 0.7,
  colorUnderMix: 1,
  chromaGain: 1.3,
  chromaNoiseIre: 4,
  headSwitchNoise: 0.6,
  tbJitterNs: 120,
  noiseIre: 2,
}

const RESETS: readonly LabReset[] = [
  { label: 'tracking', keys: ['trackAmt', 'trackPos'] },
]

export const SnowlinePanel = (props: StoryProps) => (
  <DrawingPanel {...props} name="snowline" start={START} resets={RESETS}>
    <TrackingBends />
  </DrawingPanel>
)
