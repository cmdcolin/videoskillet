import { DEFAULT_CONTROLS } from '../../core/controls'
import { CrossfaderBends } from '../../ui/LabDiagram'
import { DrawingPanel } from './DrawingPanel'

import type { Controls } from '../../core/controls'
import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

const SECOND_STATION = 7

const START = {
  ...DEFAULT_CONTROLS,
  bGain: 1,
  bGenlock: 0,
  mixPot: 1,
  mixPotPos: 0.2,
  mixPotHand: 0.3,
}

const RESETS: readonly LabReset[] = [
  { label: 'wiper', keys: ['mixPotPos'] },
  { label: 'hand', keys: ['mixPotHand'] },
]

// A studio mixer has no wiper: its B fader is the crossfade.
const throughMixer = (controls: Controls) =>
  controls.bGenlock > 0.5
    ? { ...controls, bGain: controls.mixPotPos }
    : controls

export const CrossfaderPanel = (props: StoryProps) => (
  <DrawingPanel
    {...props}
    name="crossfader"
    start={START}
    resets={RESETS}
    second={SECOND_STATION}
    adapt={throughMixer}
  >
    <CrossfaderBends />
  </DrawingPanel>
)
