import { DEFAULT_CONTROLS } from '../../core/controls'
import { RfTuningBends } from '../../ui/LabDiagram'
import { BROADCAST } from '../looks'
import { DrawingPanel } from './DrawingPanel'

import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

const START = {
  ...DEFAULT_CONTROLS,
  ...BROADCAST.patch,
  rfMistuneMHz: 0.4,
}

const RESETS: readonly LabReset[] = [
  { label: 'fine tuning', keys: ['rfMistuneMHz'] },
]

export const CrawldialPanel = (props: StoryProps) => (
  <DrawingPanel {...props} name="crawldial" start={START} resets={RESETS}>
    <RfTuningBends />
  </DrawingPanel>
)
