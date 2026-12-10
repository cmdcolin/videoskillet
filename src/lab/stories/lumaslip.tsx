import { DEFAULT_CONTROLS } from '../../core/controls'
import { FeedPlugBends } from '../../ui/LabDiagram'
import { DrawingPanel } from './DrawingPanel'

import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

// The lead half out of the jack: a dark picture under hot colour, on a set
// with its hold near the edge of lock.
const START = {
  ...DEFAULT_CONTROLS,
  aChromaPin: 0.5,
  chromaGain: 2.6,
  hHold: 0.15,
  noiseIre: 2,
}

const RESETS: readonly LabReset[] = [
  { label: 'lead', keys: ['aChromaPin', 'aSeriesCapMHz'] },
]

export const LumaslipPanel = (props: StoryProps) => (
  <DrawingPanel {...props} name="lumaslip" start={START} resets={RESETS}>
    <FeedPlugBends />
  </DrawingPanel>
)
