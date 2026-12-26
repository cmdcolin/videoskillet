import { DEFAULT_CONTROLS } from '../../core/controls'
import {
  ClipLeadsBends,
  LabSwitch,
  PatchBench,
  TapeKeys,
} from '../../ui/LabDiagram'
import { between, useJolt } from '../jolt'
import { otherChannel } from '../shows'
import { Throws } from '../throws'
import { XYPad } from '../XYPad'
import { DrawingBench } from './DrawingBench'

import type { Controls } from '../../core/controls'
import type { LabOption, LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis } from '../XYPad'

const HAND_ON_POT = 1
const WIGGLED_CLIP = 2
const TWO_ON_ONE_TERMINATOR = 2 / 3

// Both decks have the same transport. A deck off play speed hands the mixer
// its own unsteady sync, so the sum locks to one deck on some strips of the
// picture and to the other deck on the rest.
const DECK_KEYS = [
  { label: '❚❚ still', speed: 0 },
  { label: '▶ slow', speed: 0.25 },
  { label: '▶ play', speed: 1 },
  { label: '▶▶ 3×', speed: 3 },
  { label: '▶▶ 9×', speed: 9 },
]

const GENLOCK: readonly LabOption[] = [
  { label: 'off', patch: { bGenlock: 0 } },
  { label: 'on', patch: { bGenlock: 1 } },
]

// A lead from the mixer's program output, through a frame synchronizer, clipped
// back onto its own bus. The synchronizer writes fresh sync and burst, so the
// returned picture lands on the raster and only its colour goes round: the
// delay turns the hue on every lap, and whatever the decks tear into the bus
// stacks up in colour.
const LOOP_OUT = {
  cfbMix: DEFAULT_CONTROLS.cfbMix,
  cfbGain: DEFAULT_CONTROLS.cfbGain,
  cfbDelayUs: DEFAULT_CONTROLS.cfbDelayUs,
  cfbLines: DEFAULT_CONTROLS.cfbLines,
  cfbReturn: DEFAULT_CONTROLS.cfbReturn,
  cfbGenlock: DEFAULT_CONTROLS.cfbGenlock,
  chromaGain: DEFAULT_CONTROLS.chromaGain,
  crtSat: DEFAULT_CONTROLS.crtSat,
}

const LOOP_IN = {
  cfbMix: 0.88,
  cfbGain: 1.2,
  cfbDelayUs: 0.419,
  cfbLines: 2,
  cfbReturn: 1,
  cfbGenlock: 1,
  chromaGain: 2.2,
  crtSat: 1.3,
}

const START = {
  ...DEFAULT_CONTROLS,
  aGain: TWO_ON_ONE_TERMINATOR,
  bGain: TWO_ON_ONE_TERMINATOR,
  bGenlock: 0,
  mixPot: 0,
  ...LOOP_IN,
}

const LOOP: readonly LabOption[] = [
  { label: 'out', patch: LOOP_OUT },
  { label: 'in', patch: LOOP_IN },
]

// Held by hand: the clip pulled clean off deck B's jack, and deck A's lead
// crossed for as long as the key is down.
const THROWS: readonly Throw[] = [
  { name: "Yank B's clip", key: 'a', peak: { bConnector: 1 }, frames: 12 },
  { name: "Cross A's lead", key: 's', peak: { aPolarity: 1 }, frames: 8 },
]

// Both clips on one surface, so one thumb works the two leads loose together.
const CLIP_A: PadAxis = {
  key: 'aConnector',
  low: 'A clipped on',
  high: 'A loose',
  min: 0,
  max: 1,
  step: 0.01,
}

const CLIP_B: PadAxis = {
  key: 'bConnector',
  low: 'B clipped on',
  high: 'B loose',
  min: 0,
  max: 1,
  step: 0.01,
}

const RESETS: readonly LabReset[] = [
  {
    label: 'deck A',
    keys: ['aPolarity', 'aConnector', 'aPotOhms', 'shuttleX'],
  },
  {
    label: 'deck B',
    keys: ['bPolarity', 'bConnector', 'bPotOhms', 'bShuttleX', 'bGenlock'],
  },
]

// Deck A stays in the transport the VHS deck page left it in.
const KEPT = ['shuttleX'] as const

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
    <>
      <DrawingBench
        engine={props.engine}
        name="dirtymixer"
        start={START}
        resets={RESETS}
        second={otherChannel(props.channel)}
        keeps={KEPT}
        adapt={withHands}
      >
        <PatchBench>
          {(patch, board) => (
            <XYPad
              label="Clips"
              x={CLIP_A}
              y={CLIP_B}
              at={{ x: board.aConnector, y: board.bConnector }}
              home={{ x: START.aConnector, y: START.bConnector }}
              onMove={at => patch({ aConnector: at.x, bConnector: at.y })}
            />
          )}
        </PatchBench>
        <ClipLeadsBends />
        <LabSwitch name="Genlock" by={['bGenlock']} options={GENLOCK} />
        <LabSwitch name="Loop lead" by={['cfbMix']} options={LOOP} />
        <TapeKeys name="Deck A" control="shuttleX" keys={DECK_KEYS} />
        <TapeKeys name="Deck B" control="bShuttleX" keys={DECK_KEYS} />
      </DrawingBench>
      <Throws
        engine={props.engine}
        throws={THROWS}
        label="Hands on the leads"
      />
    </>
  )
}
