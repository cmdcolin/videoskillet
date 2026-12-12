import { DEFAULT_CONTROLS } from '../../core/controls'
import { MixerLoopBends } from '../../ui/LabDiagram'
import { DrawingPanel } from './DrawingPanel'

import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

const START = {
  ...DEFAULT_CONTROLS,
  cfbMix: 0.7,
  cfbGain: 1,
  cfbDelayUs: 0.15,
  cfbLines: -6,
  cfbFilterMHz: 2.6,
  cfbFilterQ: 0.55,
  cfbFilterBoost: 0.45,
  cfbGenlock: 1,
  chromaGain: 2,
  noiseIre: 1.5,
}

const RESETS: readonly LabReset[] = [
  { label: 'hue turn', keys: ['cfbDelayUs'] },
  { label: 'resonance', keys: ['cfbFilterMHz', 'cfbFilterBoost'] },
]

export const HuewheelPanel = (props: StoryProps) => (
  <DrawingPanel {...props} name="huewheel" start={START} resets={RESETS}>
    <MixerLoopBends />
  </DrawingPanel>
)
