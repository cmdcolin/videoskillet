import { DEFAULT_CONTROLS } from '../../core/controls'
import { DescramblerBends, LabSwitch } from '../../ui/LabDiagram'
import { useBroadcast } from '../broadcast'
import { between, either, useJolt } from '../jolt'
import { DrawingBench } from './DrawingPanel'

import type { Controls } from '../../core/controls'
import type { LabOption, LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

// Superman cartoons, which are in colour, so a decoded picture gets its colour
// back.
const PREMIUM = 7

// A subscriber's set: an AC-coupled sync separator that follows the picture's
// shadows once the sync is gone, and a colour killer that shuts the colour off
// when the burst comes through weak.
const SET = {
  agc: 1,
  syncSlicer: 2,
  hHold: 0.08,
  hvSagUs: 4,
  killThresh: 8,
  noiseIre: 2,
}

const SYSTEMS: readonly LabOption[] = [
  { label: 'sync suppression', patch: { scramble: 0.6, scrambleMode: 3 } },
  { label: 'inverted video', patch: { scramble: 0.7, scrambleMode: 2 } },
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

// A whack shakes a bad joint in the box, so its gate jumps and comes back.
const knocked = ({ decoderSkewUs }: Controls) => ({
  decoderSkewUs: decoderSkewUs + either() * between(1.5, 3),
})

export function ScramblerPanel(props: StoryProps) {
  const { engine, showPicture } = props
  useBroadcast(engine, PREMIUM, showPicture)
  useJolt(props, knocked)
  return (
    <DrawingBench
      engine={engine}
      name="scrambler"
      start={START}
      resets={RESETS}
    >
      <LabSwitch name="System" by={['scrambleMode']} options={SYSTEMS} />
      <DescramblerBends />
    </DrawingBench>
  )
}
