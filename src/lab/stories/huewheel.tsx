import { DEFAULT_CONTROLS } from '../../core/controls'
import { MixerLoopBends } from '../../ui/LabDiagram'
import { DrawingPanel } from './DrawingPanel'

import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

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

const RESETS: readonly LabReset[] = [
  { label: 'hue turn', keys: ['cfbDelayUs'] },
  { label: 'resonance', keys: ['cfbFilterMHz', 'cfbFilterBoost'] },
]

export const HuewheelPanel = (props: StoryProps) => (
  <DrawingPanel {...props} name="huewheel" start={START} resets={RESETS}>
    <MixerLoopBends />
  </DrawingPanel>
)
