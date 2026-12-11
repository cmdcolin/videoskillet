import { DEFAULT_CONTROLS } from '../../core/controls'
import { CrossfaderBends } from '../../ui/LabDiagram'
import { DrawingPanel } from './DrawingPanel'

import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

const SECOND_STATION = 7

const START = {
  ...DEFAULT_CONTROLS,
  bGain: 1,
  bGenlock: 0,
  mixPot: 1,
  mixPotPos: 0,
  mixPotHand: 0,
}

const RESETS: readonly LabReset[] = [
  { label: 'wiper', keys: ['mixPotPos'] },
  { label: 'hand', keys: ['mixPotHand'] },
]

export const CrossfaderPanel = (props: StoryProps) => (
  <DrawingPanel
    {...props}
    name="crossfader"
    start={START}
    resets={RESETS}
    second={SECOND_STATION}
  >
    <CrossfaderBends />
  </DrawingPanel>
)
