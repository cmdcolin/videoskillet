import { DEFAULT_CONTROLS } from '../../core/controls'
import { DeflectionBends } from '../../ui/LabDiagram'
import { BROADCAST } from '../looks'
import { DrawingPanel } from './DrawingPanel'

import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

const START = {
  ...DEFAULT_CONTROLS,
  ...BROADCAST.patch,
  hvSagUs: 9,
  hvRing: 0.45,
}

const RESETS: readonly LabReset[] = [
  { label: 'sag', keys: ['hvSagUs'] },
  { label: 'limiter', keys: ['abl'] },
]

export const BellowsPanel = (props: StoryProps) => (
  <DrawingPanel {...props} name="bellows" start={START} resets={RESETS}>
    <DeflectionBends />
  </DrawingPanel>
)
