import { DEFAULT_CONTROLS } from '../../core/controls'
import { RecordingBends } from '../../ui/LabDiagram'
import { DrawingPanel } from './DrawingPanel'

import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

const START = {
  ...DEFAULT_CONTROLS,
  fmOverdev: 0.95,
  fmStreakUs: 0.7,
  colorUnderMix: 1,
  lumaMHz: 3,
  lumaPeak: 3,
  chromaGain: 1.6,
  chromaNoiseIre: 8,
  noiseIre: 2,
}

const RESETS: readonly LabReset[] = [
  { label: 'ceiling', keys: ['fmOverdev'] },
  { label: 'sharpening', keys: ['lumaMHz', 'lumaPeak'] },
]

export const OverdrivePanel = (props: StoryProps) => (
  <DrawingPanel {...props} name="overdrive" start={START} resets={RESETS}>
    <RecordingBends />
  </DrawingPanel>
)
