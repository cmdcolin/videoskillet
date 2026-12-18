import { DEFAULT_CONTROLS } from '../../core/controls'
import { DescramblerBends, LabSwitch } from '../../ui/LabDiagram'
import { between, either, useJolt } from '../jolt'
import { Throws } from '../throws'
import { DrawingBench } from './DrawingBench'

import type { Controls } from '../../core/controls'
import type { LabOption, LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'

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
const SYSTEMS: readonly LabOption[] = [
  { label: 'sync suppression', patch: { scramble: 1, scrambleMode: 3 } },
  { label: 'inverted video', patch: { scramble: 1, scrambleMode: 2 } },
  { label: 'keyed modes', patch: { scramble: 1, scrambleMode: 6 } },
]

// The box is in, but its key receiver is off the sound carrier and its gate
// runs late, so it restores nothing until the key is found.
const START: Controls = {
  ...DEFAULT_CONTROLS,
  ...SET,
  ...SYSTEMS[0]!.patch,
  decoderDb: 10,
  decoderKeyKHz: 260,
  decoderSkewUs: 2.5,
  decoderInvert: 0,
}

const RESETS: readonly LabReset[] = [
  {
    label: 'decoder',
    keys: ['decoderKeyKHz', 'decoderSkewUs', 'decoderInvert'],
  },
]

// A loose connector on the drop cable weakens the whole channel. The picture
// fills with snow and the box's key receiver misses most of its pulses, so a
// tuned box lets lines through scrambled.
const THROWS: readonly Throw[] = [
  {
    name: 'Wiggle the drop cable',
    key: 'a',
    peak: { rfSnow: 0.35 },
    frames: 12,
  },
]

// A whack shakes a bad joint in the box, so its gate jumps and comes back.
const knocked = ({ decoderSkewUs }: Controls) => ({
  decoderSkewUs: decoderSkewUs + either() * between(1.5, 3),
})

export function ScramblerPanel(props: StoryProps) {
  useJolt(props, knocked)
  return (
    <DrawingBench
      engine={props.engine}
      name="scrambler"
      start={START}
      resets={RESETS}
    >
      <LabSwitch name="System" by={['scrambleMode']} options={SYSTEMS} />
      <DescramblerBends />
      <Throws engine={props.engine} throws={THROWS} />
    </DrawingBench>
  )
}
