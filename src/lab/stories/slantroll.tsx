import { DEFAULT_CONTROLS } from '../../core/controls'
import { LabSwitch, PatchBench, SyncBends } from '../../ui/LabDiagram'
import { between, either, useJolt } from '../jolt'
import { BROADCAST } from '../looks'
import { Throws } from '../throws'
import { XYPad } from '../XYPad'
import { DrawingBench } from './DrawingBench'

import type { ControlKey } from '../../core/controls'
import type { LabOption, LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis } from '../XYPad'

// Both choices set the same controls, so each puts back what the other changed.
const NO_CAMERA = {
  fbMix: 0,
  fbGain: DEFAULT_CONTROLS.fbGain,
  fbZoom: DEFAULT_CONTROLS.fbZoom,
  fbFocus: DEFAULT_CONTROLS.fbFocus,
  fbKnee: DEFAULT_CONTROLS.fbKnee,
  fbBlack: DEFAULT_CONTROLS.fbBlack,
  tintDeg: 0,
}

// The colour killer is off and the colour is turned up, so on a torn line the
// burst gate samples picture instead of burst and the colour locks to whatever
// it finds there. The colour circuits take dozens of lines to follow, so that
// wrong hue bleeds down the picture. Bright picture pulls the supply down and
// drags the lines sideways.
const BARE_SET = {
  ...NO_CAMERA,
  killThresh: 0,
  chromaGain: 2.4,
  crtSat: 1.5,
  accLagLines: 30,
  afpcLagLines: 40,
  hvSagUs: 22,
  hvRing: 0.6,
  abl: 0.6,
}

// A camera films the screen and its shot is mixed back into the picture the
// set receives. The picture rolls a little further on every lap, so each lap
// smears down the screen, and the set's tint error turns the hue a step per lap.
const CAMERA = {
  fbMix: 0.82,
  fbGain: 1.08,
  fbZoom: 1,
  fbFocus: 0.9,
  fbKnee: 0.5,
  fbBlack: 0.05,
  tintDeg: 35,
  killThresh: 0,
  chromaGain: 2.2,
  crtSat: 1.5,
  accLagLines: 0,
  afpcLagLines: 0,
  hvSagUs: 0,
  hvRing: DEFAULT_CONTROLS.hvRing,
  abl: 0,
}

const SETS: readonly LabOption[] = [
  { label: 'bare set', patch: BARE_SET },
  { label: 'camera on the set', patch: CAMERA },
]

const SET_IS: readonly ControlKey[] = ['fbMix']

const START = {
  ...DEFAULT_CONTROLS,
  ...BROADCAST.patch,
  ...BARE_SET,
  hHold: 0.15,
  vHold: 0.15,
  syncBendUs: 7,
  hDetuneHz: 120,
  vFreqHz: 60.9,
  noiseIre: 2,
}

const RESETS: readonly LabReset[] = [
  { label: 'line oscillator', keys: ['hDetuneHz'] },
  { label: 'field oscillator', keys: ['vFreqHz'] },
]

// Larger detunes to the left and faster fields at the bottom, so the puck
// leans and rolls the way the picture does.
const LINE: PadAxis = {
  key: 'hDetuneHz',
  low: 'leans left',
  high: 'leans right',
  min: 400,
  max: -400,
  step: 10,
}

const FIELD: PadAxis = {
  key: 'vFreqHz',
  low: 'rolls down',
  high: 'rolls up',
  min: 65,
  max: 55,
  step: 0.05,
}

// The hold knobs turned hard over while the button is held: both oscillators
// run far from their rates and the flywheel barely pulls, so the picture
// shreds into slanting bars and rolls fast.
const THROWS: readonly Throw[] = [
  {
    name: 'Twist the holds',
    key: 'a',
    peak: { vFreqHz: 52, hDetuneHz: 900, hHold: 0.02, vHold: 0 },
    frames: 40,
  },
  {
    // The sync leads are bent hard while the supply sags, so the whole raster
    // buckles.
    name: 'Buckle the lines',
    key: 's',
    peak: {
      syncBendUs: -40,
      hHold: 0.9,
      hDetuneHz: 0,
      vFreqHz: 59.94,
      hvSagUs: 60,
    },
    frames: 16,
  },
  {
    name: 'Film the set',
    key: 'd',
    peak: {
      fbMix: 0.82,
      fbGain: 1.08,
      fbZoom: 1.06,
      fbRotateDeg: 9,
      tintDeg: 35,
    },
    frames: 30,
  },
]

const SHAKE_FRAMES = 60

// A whack on the cabinet throws both oscillators off their rates.
const shaken = () => ({
  hDetuneHz: either() * between(300, 400),
  vFreqHz: 60 + either() * 3,
  hHold: 0.05,
  syncBendUs: either() * between(25, 40),
})

export function SlantrollPanel(props: StoryProps) {
  useJolt(props, shaken, SHAKE_FRAMES)
  return (
    <>
      <Throws engine={props.engine} throws={THROWS} label="Hold knobs" />
      <DrawingBench
        engine={props.engine}
        name="slantroll"
        start={START}
        resets={RESETS}
      >
        <LabSwitch name="Preset" by={SET_IS} options={SETS} />
        <PatchBench>
          {(patch, board) => (
            <XYPad
              label="Oscillators"
              x={LINE}
              y={FIELD}
              at={{ x: board.hDetuneHz, y: board.vFreqHz }}
              onMove={at => patch({ hDetuneHz: at.x, vFreqHz: at.y })}
            />
          )}
        </PatchBench>
        <SyncBends />
      </DrawingBench>
    </>
  )
}
