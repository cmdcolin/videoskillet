import { DEFAULT_CONTROLS } from '../../core/controls'
import { FeedContactBends } from '../../ui/LabDiagram'
import { DrawingPanel } from './DrawingPanel'

import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

const START = {
  ...DEFAULT_CONTROLS,
  aConnector: 0.5,
  aConnectorMode: 0,
}

const RESETS: readonly LabReset[] = [
  { label: 'plug', keys: ['aConnector', 'aConnectorMode'] },
]

export const JiggleplugPanel = (props: StoryProps) => (
  <DrawingPanel {...props} name="jiggleplug" start={START} resets={RESETS}>
    <FeedContactBends />
  </DrawingPanel>
)
