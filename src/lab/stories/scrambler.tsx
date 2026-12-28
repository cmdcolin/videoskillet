import { DEFAULT_CONTROLS } from '../../core/controls'
import { KEY_LOST_KHZ } from '../../core/signal/keyreceiver'
import { DescramblerBends, LabSwitch, PatchBench } from '../../ui/LabDiagram'
import { between, either, useJolt } from '../jolt'
import { FILMED } from '../looks'
import { Extra } from '../more'
import { Throws } from '../throws'
import { XYPad } from '../XYPad'
import { DrawingBench } from './DrawingBench'

import type { Controls } from '../../core/controls'
import type { LabOption } from '../../ui/LabDiagram'
import type { Circle } from '../cycle'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis } from '../XYPad'

// A subscriber's set: an AC-coupled sync separator that follows the picture's
// shadows once the sync is gone, and a colour killer turned all the way down,
// so the colour stays on with a weak burst. Its colour circuits hold their
// reference for dozens of lines, so on a torn line they measure the colour
// against the wrong stretch and the hues smear.
const SET = {
  agc: 1,
  syncSlicer: 2,
  hHold: 0.08,
  hvSagUs: 4,
  killThresh: 0,
  chromaGain: 2.2,
  crtSat: 1.5,
  accLagLines: 30,
  afpcLagLines: 40,
  noiseIre: 2,
}

// Sync suppression cuts the carrier by the full 10 dB, so the field pulses
// drop below what the set recognises and the frame slips.
// All three set the channel too. Inverted video arrives on a bad line, which
// keeps its negative from washing out to a flat white.
const CHANNEL = { scramble: 1, rfSnow: 0, humMod: 0, hvSagUs: SET.hvSagUs }

const SYSTEMS: readonly LabOption[] = [
  { label: 'sync suppression', patch: { ...CHANNEL, scrambleMode: 3 } },
  {
    label: 'inverted video',
    patch: {
      ...CHANNEL,
      scrambleMode: 2,
      rfSnow: 0.12,
      humMod: 0.35,
      hvSagUs: 25,
    },
  },
  { label: 'keyed modes', patch: { ...CHANNEL, scrambleMode: 6 } },
]

// The box is in, but its key receiver is just far enough off the sound carrier
// to miss the key, and its gate runs late, so it restores nothing until a hand
// brings the receiver in.
const START: Controls = {
  ...DEFAULT_CONTROLS,
  ...SET,
  ...SYSTEMS[0]!.patch,
  decoderDb: 10,
  decoderKeyKHz: KEY_LOST_KHZ,
  decoderSkewUs: -2.5,
  decoderInvert: 0,
}

// A loose connector on the drop cable weakens the channel and lifts the
// shield's ground. Snow comes up and the box's key receiver misses some of its
// pulses, so a tuned box lets lines through scrambled. Mains hum rides on the
// channel's level, so the set's AGC and holds chase it and torn bands roll
// through the picture. More snow than this pulls the whites down to black and
// the picture goes dark.
const THROWS: readonly Throw[] = [
  {
    name: 'Wiggle the drop cable',
    key: 'a',
    peak: { rfSnow: 0.15, humMod: 0.25 },
    frames: 12,
  },
  {
    name: 'Roll the frame',
    key: 's',
    peak: { vFreqHz: 55, vHold: 0, hDetuneHz: 500 },
    frames: 16,
  },
  {
    // A camera on the set joins the channel.
    name: 'Film the set',
    key: 'd',
    peak: { ...FILMED, agc: 0 },
    frames: 30,
  },
]

// A gate that runs late by more than this blacks the picture out, so the pad
// stops short of it.
const TUNING: PadAxis = {
  key: 'decoderKeyKHz',
  low: 'below the key',
  high: 'above the key',
  min: -KEY_LOST_KHZ,
  max: KEY_LOST_KHZ,
  step: 5,
}

const TIMING: PadAxis = {
  key: 'decoderSkewUs',
  low: 'gate early',
  high: 'gate on time',
  min: -4,
  max: 0,
  step: 0.1,
}

// Round the middle of the pad the receiver has the key and an early gate blacks
// out most of the picture, so a cycle goes round the side that shows it.
const NEAR_THE_KEY: Circle = { x: 0.7, y: 0.375, near: 0.15, far: 0.15 }

// A whack shakes a bad joint in the box, so its gate and key receiver jump and
// come back.
const knocked = () => ({
  decoderSkewUs: -between(1.5, 4),
  decoderKeyKHz: either() * between(40, 120),
})

// A lost key blacks the screen out twice a whack, so a kick shakes the set's line
// oscillator and the box's gate, and the key holds.
const kicked = () => ({
  syncBendUs: either() * between(25, 35),
  hDetuneHz: either() * between(300, 400),
  decoderSkewUs: -between(1.5, 4),
})

export function ScramblerPanel(props: StoryProps) {
  useJolt(props, knocked, undefined, kicked)
  return (
    <DrawingBench engine={props.engine} name="scrambler" start={START}>
      <LabSwitch name="System" by={['scrambleMode']} options={SYSTEMS} />
      <PatchBench>
        {(patch, board) => (
          <XYPad
            label="Key and gate"
            x={TUNING}
            y={TIMING}
            at={{ x: board.decoderKeyKHz, y: board.decoderSkewUs }}
            home={{ x: START.decoderKeyKHz, y: START.decoderSkewUs }}
            circle={NEAR_THE_KEY}
            onMove={at => patch({ decoderKeyKHz: at.x, decoderSkewUs: at.y })}
          />
        )}
      </PatchBench>
      <Throws engine={props.engine} throws={THROWS} />
      <Extra>
        <DescramblerBends />
      </Extra>
    </DrawingBench>
  )
}
