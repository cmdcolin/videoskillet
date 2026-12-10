import { DEFAULT_CONTROLS } from '../../core/controls'
import { GhostBends } from '../../ui/LabDiagram'
import { DrawingPanel } from './DrawingPanel'

import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

const START = {
  ...DEFAULT_CONTROLS,
  ghostDelayUs: 4.2,
  ghostGain: 0.35,
  chromaGain: 1.4,
  rfSnow: 0.08,
  crtBloom: 0.4,
}

const RESETS: readonly LabReset[] = [
  { label: 'echo', keys: ['ghostDelayUs', 'ghostGain'] },
]

export const LatecomerPanel = (props: StoryProps) => (
  <DrawingPanel {...props} name="latecomer" start={START} resets={RESETS}>
    <GhostBends />
  </DrawingPanel>
)
