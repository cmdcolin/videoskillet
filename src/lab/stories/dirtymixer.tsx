import { DEFAULT_CONTROLS } from '../../core/controls'
import { ClipLeadsBends, TapeKeys } from '../../ui/LabDiagram'
import { DrawingPanel } from './DrawingPanel'

import type { Controls } from '../../core/controls'
import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

const SECOND_STATION = 7
const HAND_ON_POT = 0.5
const WIGGLED_CLIP = 2
const TWO_ON_ONE_TERMINATOR = 2 / 3

const START = {
  ...DEFAULT_CONTROLS,
  aGain: TWO_ON_ONE_TERMINATOR,
  bGain: TWO_ON_ONE_TERMINATOR,
  bGenlock: 0,
  mixPot: 0,
}

const DECK_B_KEYS = [
  { label: '❚❚ still', speed: 0 },
  { label: '▶ play', speed: 1 },
  { label: '▶▶ 3×', speed: 3 },
  { label: '▶▶ 9×', speed: 9 },
]

const RESETS: readonly LabReset[] = [
  { label: 'deck A', keys: ['aPolarity', 'aConnector', 'aPotOhms'] },
  {
    label: 'deck B',
    keys: ['bPolarity', 'bConnector', 'bPotOhms', 'bShuttleX'],
  },
]

// A pot with a hand on it, and a clip that is loose on both its contacts.
const withHands = (controls: Controls) => ({
  ...controls,
  aPotFiddle: controls.aPotOhms > 0 ? HAND_ON_POT : 0,
  bPotFiddle: controls.bPotOhms > 0 ? HAND_ON_POT : 0,
  aConnectorMode: WIGGLED_CLIP,
  bConnectorMode: WIGGLED_CLIP,
})

export const DirtymixerPanel = (props: StoryProps) => (
  <DrawingPanel
    {...props}
    name="dirtymixer"
    start={START}
    resets={RESETS}
    second={SECOND_STATION}
    adapt={withHands}
  >
    <ClipLeadsBends />
    <TapeKeys name="Deck B" control="bShuttleX" keys={DECK_B_KEYS} />
  </DrawingPanel>
)
