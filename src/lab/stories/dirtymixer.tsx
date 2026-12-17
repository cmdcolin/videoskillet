import { DEFAULT_CONTROLS } from '../../core/controls'
import { ClipLeadsBends, LabSwitch, TapeKeys } from '../../ui/LabDiagram'
import { between, useJolt } from '../jolt'
import { otherChannel } from '../shows'
import { DrawingBench } from './DrawingBench'

import type { Controls } from '../../core/controls'
import type { LabOption, LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

const HAND_ON_POT = 1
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

const GENLOCK: readonly LabOption[] = [
  { label: 'off', patch: { bGenlock: 0 } },
  { label: 'on', patch: { bGenlock: 1 } },
]

const RESETS: readonly LabReset[] = [
  { label: 'deck A', keys: ['aPolarity', 'aConnector', 'aPotOhms'] },
  {
    label: 'deck B',
    keys: ['bPolarity', 'bConnector', 'bPotOhms', 'bShuttleX', 'bGenlock'],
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

const rattled = ({ aConnector, bConnector, aPotOhms, bPotOhms }: Controls) => {
  const hard = between(0.7, 0.95)
  const soft = between(0.3, 0.55)
  const aTakesIt = Math.random() < 0.5
  return {
    aConnector: Math.max(aConnector, aTakesIt ? hard : soft),
    bConnector: Math.max(bConnector, aTakesIt ? soft : hard),
    ...(aPotOhms > 0 ? { aPotFiddle: 1 } : {}),
    ...(bPotOhms > 0 ? { bPotFiddle: 1 } : {}),
  }
}

export function DirtymixerPanel(props: StoryProps) {
  useJolt(props, rattled)
  return (
    <DrawingBench
      engine={props.engine}
      name="dirtymixer"
      start={START}
      resets={RESETS}
      second={otherChannel(props.channel)}
      adapt={withHands}
    >
      <ClipLeadsBends />
      <LabSwitch name="Genlock" by={['bGenlock']} options={GENLOCK} />
      <TapeKeys name="Deck B" control="bShuttleX" keys={DECK_B_KEYS} />
    </DrawingBench>
  )
}
