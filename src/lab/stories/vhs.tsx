import { DEFAULT_CONTROLS } from '../../core/controls'
import { LabSwitch, PatchBench, TapeKeys } from '../../ui/LabDiagram'
import { between, either, useJolt } from '../jolt'
import { OLD_SET } from '../looks'
import { Extra } from '../more'
import { SLOW_TAPE, useSlowTape } from '../slowTape'
import { Throws } from '../throws'
import { XYPad } from '../XYPad'
import { DrawingBench } from './DrawingBench'

import type { ControlKey, Controls } from '../../core/controls'
import type { LabOption, TapeKey } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis } from '../XYPad'

// These are the deck's transport keys. Slow motion pulses the capstan, so the
// picture steps a frame at a time and the noise bar jumps at every step.
const KEYS: readonly TapeKey[] = [
  { label: '◀◀ rev', speed: -2 },
  { label: '❚❚ pause', speed: 0 },
  { label: 'slow ⅒', speed: 0.1 },
  { label: 'slow ¼', speed: 0.25 },
  { label: '▶ play', speed: 1 },
  { label: '▶▶ cue', speed: 4 },
]

// Each tape sets the same controls, so choosing one puts back what the tape
// before it changed. The deck's sharpness stays at zero on all three. The
// dirty mixer's loop lead sends the picture through the deck again on every
// lap, and a sharpened edge gains on each lap until the picture washes out to
// white.
const RENTAL = {
  dubGens: 1,
  lumaMHz: 2.8,
  lumaPeak: 0,
  noiseIre: 3,
  chromaNoiseIre: 6,
  underJitterDeg: 4,
  tbJitterNs: 150,
  tbWowNs: 300,
  tbStickNs: 0,
  headSwitchShiftUs: 0.8,
  headSwitchNoise: 0.4,
  dropoutRate: 6,
  dropoutLenUs: 5,
  dropoutComp: 0,
}

// The deck has eaten this tape. The creases stick to the drum and jump free,
// so whole strips of the picture shear sideways, and the head switch lands far
// up the frame. The crease holds the tape off the head in long gaps.
const CHEWED = {
  dubGens: 1,
  lumaMHz: 2.8,
  lumaPeak: 0,
  noiseIre: 3,
  chromaNoiseIre: 6,
  underJitterDeg: 4,
  tbJitterNs: 150,
  tbWowNs: 2500,
  tbStickNs: 9000,
  headSwitchShiftUs: 8,
  headSwitchNoise: 1,
  dropoutRate: 10,
  dropoutLenUs: 40,
  dropoutComp: 0,
}

// The binder has broken down. Oxide comes off, so the head reads nothing
// several times a line, and the tape sticks to the drum and jumps free. The
// deck's compensator fills each gap from the line above, which arrives half a
// subcarrier cycle out, so the gaps come out in the complementary colour.
const SHEDDING = {
  dubGens: 1,
  lumaMHz: 2.9,
  lumaPeak: 0,
  noiseIre: 2.5,
  chromaNoiseIre: 14,
  underJitterDeg: 4,
  tbJitterNs: 120,
  tbWowNs: 300,
  tbStickNs: 2500,
  headSwitchShiftUs: 0.8,
  headSwitchNoise: 0.4,
  dropoutRate: 120,
  dropoutLenUs: 30,
  dropoutComp: 1,
}

const TAPES: readonly LabOption[] = [
  { label: 'chewed', patch: CHEWED },
  { label: 'rental', patch: RENTAL },
  { label: 'shedding', patch: SHEDDING },
]

const TAPE_IS: readonly ControlKey[] = ['dropoutComp', 'tbStickNs']

// Locked, the head follows its track. Off track it reads part of the
// neighbouring track, and a band of snow sits where the pad puts it. Hunting,
// the auto-tracking servo sweeps the band and never settles, and every pulse
// of slow motion knocks it off again.
const TRACKING: readonly LabOption[] = [
  { label: 'locked', patch: { trackAmt: 0, trackHunt: 0, trackKick: 0.6 } },
  {
    label: 'off track',
    patch: { trackAmt: 0.55, trackHunt: 0, trackKick: 0.6 },
  },
  { label: 'hunting', patch: { trackAmt: 0, trackHunt: 0.85, trackKick: 0.9 } },
]

const TRACKING_IS: readonly ControlKey[] = ['trackAmt', 'trackHunt']

// The deck keys its transport word over the picture, with the tape counter
// under it.
const DISPLAY: readonly LabOption[] = [
  { label: 'off', patch: { osd: 0, osdCounter: 0 } },
  { label: 'on', patch: { osd: 0.9, osdCounter: 1 } },
]

// The set tears under each noise bar, and its colour killer is off, so a torn
// line keeps its colour and smears it into the lines below. Its sync separator
// follows the peak and its gain is fixed: with the old set's own, the chewed
// tape pumps the whole picture's brightness about six times a second, and three
// is the most that is safe to watch.
const START = {
  ...DEFAULT_CONTROLS,
  ...CHEWED,
  ...TRACKING[0]!.patch,
  ...DISPLAY[1]!.patch,
  colorUnderMix: 1,
  demodMHz: 0.5,
  ...OLD_SET,
  syncSlicer: 1,
  agc: 0,
  shuttleX: 0.25,
}

// The pad has the shuttle ring across and the tracking control up. Pause sits
// a third of the way along and play half way, so slow motion has room between
// them.
const SHUTTLE: PadAxis = {
  key: 'shuttleX',
  low: 'review',
  high: 'cue',
  min: -2,
  max: 4,
  step: 0.05,
}

const TRACK: PadAxis = {
  key: 'trackPos',
  low: 'bar down',
  high: 'bar up',
  min: 1,
  max: 0,
  step: 0.005,
}

// Each key holds its transport while it is down. On release the deck goes back
// to the transport it was in.
const THROWS: readonly Throw[] = [
  { name: 'Pause', key: 'a', peak: { shuttleX: 0 }, frames: 6 },
  { name: 'Slow', key: 's', peak: { shuttleX: 0.15 }, frames: 6 },
  { name: 'Search', key: 'd', peak: { shuttleX: 4 }, frames: 6 },
]

// A knock on the deck's lid shifts the tape against the drum. The head leaves
// its track, the tape speed lurches and the head switch lands late.
const knocked = () => ({
  trackAmt: between(0.6, 0.9),
  tbWowNs: between(3000, 6000),
  headSwitchShiftUs: either() * between(4, 9),
})

const slowed = (board: Controls): Controls =>
  board.tbStickNs >= CHEWED.tbStickNs ? { ...board, ...SLOW_TAPE } : board

const asSet = (board: Controls) => board

export function VhsPanel(props: StoryProps) {
  useJolt(props, knocked)
  const slow = useSlowTape()
  return (
    <DrawingBench
      engine={props.engine}
      name="vhs"
      start={START}
      adapt={slow ? slowed : asSet}
    >
      <LabSwitch name="Tape" by={TAPE_IS} options={TAPES} />
      <TapeKeys name="Deck" control="shuttleX" keys={KEYS} />
      <PatchBench>
        {(patch, board) => (
          <XYPad
            label="Shuttle and tracking"
            x={SHUTTLE}
            y={TRACK}
            at={{ x: board.shuttleX, y: board.trackPos }}
            home={{ x: START.shuttleX, y: START.trackPos }}
            onMove={at => patch({ shuttleX: at.x, trackPos: at.y })}
          />
        )}
      </PatchBench>
      <Extra>
        <LabSwitch name="Tracking" by={TRACKING_IS} options={TRACKING} />
        <LabSwitch name="Display" by={['osd']} options={DISPLAY} />
        <Throws
          engine={props.engine}
          throws={THROWS}
          label="Hold a transport"
        />
      </Extra>
    </DrawingBench>
  )
}
