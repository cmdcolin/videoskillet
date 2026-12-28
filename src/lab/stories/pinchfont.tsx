import { useEffect, useRef, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { clamp } from '../../core/math'
import { ChyronBends, LabDrawing, ToggleButtonGroup } from '../../ui/LabDiagram'
import { Changed } from '../Changed'
import { numberCodec, pointCodec, slugCodec } from '../hashParams'
import { between, either, onJolt, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { BROADCAST, COLOUR_IN_THE_DARK } from '../looks'
import { CyclePresets } from '../LoopButton'
import { holds, STORE_AT_REST, useReopened } from '../reopened'
import { Throws } from '../throws'
import { benchFromHash, keepBench, useHashState } from '../useHashState'
import { usePresetCycle } from '../usePresetCycle'
import { XYPad } from '../XYPad'
import { pageRows } from './chyronPage'

import type { ControlKey, Controls } from '../../core/controls'
import type { LabReset } from '../../ui/LabDiagram'
import type { Codec } from '../hashParams'
import type { Look } from '../looks'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis, PadPoint } from '../XYPad'

const WORDS = 'TONIGHT AT ELEVEN'
const MAX_WORDS = 20

const CAPTION: Codec<string> = {
  read: text => text.slice(0, MAX_WORDS),
  write: text => text,
}

// The set itself is a good one: its supply holds and its lines stay put, so the
// letters are what breaks.
const START = {
  ...DEFAULT_CONTROLS,
  ...BROADCAST.patch,
  rfSnow: 0.03,
  noiseIre: 3,
  syncSlicer: 1,
  hHold: 0.5,
  killThresh: 0,
  chromaGain: 1.3,
  crtSat: 1.1,
  cgMix: 1,
  cgX: 0.08,
  cgY: 0.42,
  cgScale: 6,
  cgEdgeX: 6,
  cgEdgeY: 4,
  cgSat: 0.9,
  cgHueDeg: 165,
  cgFill: 112,
}

const SETUP: readonly ControlKey[] = [
  'cgMix',
  'cgFill',
  'cgX',
  'cgY',
  'cgScale',
  'cgEdgeX',
  'cgEdgeY',
]

const RESETS: readonly LabReset[] = [
  {
    label: 'Free all lines',
    keys: ['cgPageAddr', 'cgRomAddr', 'cgRomData', 'cgRomCross'],
    to: { cgPageAddr: 0, cgRomAddr: 0, cgRomData: 0, cgRomCross: 0 },
  },
]

// A camera films the set, words and all, and its return goes in under them. Its
// line sweep runs backwards, so each lap lays down the picture and the words the
// other way round from the last. The halo is only a few pixels wide, which draws
// the tuner's noise out into a grain. Every preset has the camera wired up, so the
// pad can bring it in on any of them.
const CAMERA = {
  fbMirror: 1,
  fbGain: 1.05,
  fbZoom: 1,
  fbFocus: 0.1,
  fbBlack: 0.05,
  fbKnee: 0.6,
  fbVign: 0.4,
  fbHalo: 0.6,
  fbHaloPx: 6,
  fbLag: 0.1,
  fbComet: 0.2,
} satisfies Partial<Controls>

// The deck patches a dropout with the last good line, and here its detector
// fires on bright picture, which the letters are. Its noise makes it cut in and
// out in dashes, and the tape's wander lands each repeat to one side of the last.
const TORN = {
  ...CAMERA,
  misfireNoiseIre: 14,
  misfireWanderUs: 4,
} satisfies Partial<Controls>

const HOLDS = 110

const TEAR: PadAxis = {
  key: 'misfireLevelIre',
  low: 'letters hold',
  high: 'letters tear',
  min: HOLDS,
  max: 56,
  step: 1,
}

const LAYERS: PadAxis = {
  key: 'fbMix',
  low: 'one layer',
  high: 'many layers',
  min: 0,
  max: 0.7,
  step: 0.01,
}

// The letters peak over the detector's highest setting, so at that end of the pad
// it is switched out.
const steered = ({ x, y }: PadPoint) => ({
  misfireMode: x < HOLDS ? 1 : 0,
  misfireLevelIre: x,
  fbMix: y,
})

const onPad = ({ misfireMode, misfireLevelIre, fbMix }: Controls) => ({
  x: misfireMode === 1 ? clamp(misfireLevelIre, TEAR.max, TEAR.min) : HOLDS,
  y: clamp(fbMix, LAYERS.min, LAYERS.max),
})

const AT = pointCodec(
  numberCodec(TEAR.max, TEAR.min),
  numberCodec(LAYERS.min, LAYERS.max),
)

// Each look sets only controls the drawing leaves alone, so the lines held in the
// drawing stay held. `home` is where the pad starts.
const PRESETS: readonly {
  slug: string
  name: string
  home: PadPoint
  look: Look
}[] = [
  {
    slug: 'torn',
    name: 'torn letters',
    home: { x: 82, y: 0 },
    look: { patch: TORN },
  },
  {
    // The detector trips on skin and cloth too.
    slug: 'face',
    name: 'torn face',
    home: { x: 64, y: 0 },
    look: { patch: TORN },
  },
  {
    slug: 'doubled',
    name: 'doubled',
    home: { x: 80, y: 0.36 },
    look: { patch: TORN },
  },
  {
    slug: 'woven',
    name: 'woven',
    home: { x: 84, y: 0.46 },
    look: {
      patch: {
        ...TORN,
        misfireNoiseIre: 16,
        noiseIre: 7,
        fbGain: 1.08,
        fbRotateDeg: 4,
        fbHalo: 0.9,
      },
    },
  },
  {
    // The letters are filled from the mixer's loop.
    slug: 'loop',
    name: 'colour loop',
    home: { x: HOLDS, y: 0 },
    look: {
      ...COLOUR_IN_THE_DARK,
      patch: { ...CAMERA, ...COLOUR_IN_THE_DARK.patch, cgFillFrom: 1 },
    },
  },
  {
    slug: 'own',
    name: 'clean',
    home: { x: HOLDS, y: 0 },
    look: { patch: CAMERA },
  },
]

// Held by hand: the address counter loses count, so huge letters run through the
// font, the font ROM's lines cross, the set loses its vertical hold, and the
// camera swings round on its head, so the words and their reflections cross. The
// first and the third run slowly, because faster they flash the whole screen.
const THROWS: readonly Throw[] = [
  {
    name: 'Slip the counter',
    key: 'a',
    peak: {
      cgRomSlip: 0.2,
      cgRomLineSlip: 0.06,
      cgScale: 12,
      cgX: 0,
      cgY: 0,
    },
    frames: 20,
  },
  {
    name: 'Cross the font',
    key: 's',
    peak: {
      cgRomAddr: 5,
      cgRomData: 3,
      cgRomCross: 4,
      cgPageAddr: 0,
      cgScale: 12,
      cgX: 0,
      cgY: 0,
      cgFill: 120,
    },
    frames: 20,
  },
  {
    name: 'Roll the titles',
    key: 'd',
    peak: { vFreqHz: 59.4, vHold: 0 },
    frames: 20,
  },
  {
    name: 'Swing the camera',
    key: 'g',
    peak: {
      fbMix: 0.7,
      fbGain: 1,
      fbRotateDeg: 60,
      fbZoom: 0.8,
      fbHalo: 0.3,
      fbLag: 0.5,
    },
    frames: 30,
  },
]

const counterSlipped = () => ({
  cgRomSlip: either() * between(1, 3),
  cgRomLineSlip: either() * between(0.05, 0.1),
  hDetuneHz: either() * between(250, 400),
  hHold: 0.02,
})

export function PinchfontPanel({ engine, onWhack }: StoryProps) {
  useJolt({ engine, onWhack }, counterSlipped)

  const [words, setWords] = useHashState('caption', CAPTION, WORDS)
  const [chosen, setChosen] = useHashState(
    'fill',
    slugCodec(PRESETS.map(p => p.slug)),
    0,
  )
  const { look, home } = PRESETS[chosen]!
  const [at, setAt] = useHashState('pad', AT, home, () =>
    onPad(engine.getControls()),
  )
  const reopened = useReopened()
  const [from] = useState(() =>
    reopened ? engine.getControls() : benchFromHash(START),
  )
  const board = useRef<Controls>(from)
  const [lost, setLost] = useState(() => reopened && !holds(from, look.patch))
  const [take, setTake] = useState(0)
  const pick = (index: number) => {
    if (lost) board.current = { ...board.current, ...STORE_AT_REST }
    setChosen(index)
    setAt(PRESETS[index]!.home)
    setLost(false)
    setTake(n => n + 1)
  }
  const cycle = usePresetCycle(() => pick((chosen + 1) % PRESETS.length))

  useEffect(() => {
    engine.applyControls({ ...board.current, ...look.patch, ...steered(at) })
    engine.setModSlots([...(look.mod ?? [])])
    // oxlint-disable-next-line react/exhaustive-deps
  }, [look, take])

  useEffect(() => {
    engine.applyControls(steered(at))
  }, [engine, at])

  useEffect(() => {
    engine.setCaption(pageRows(words).join('\n'))
    return () => engine.setCaption('')
  }, [engine, words])

  return (
    <div className={styles.drawing}>
      <div className={styles.row}>
        <ToggleButtonGroup
          label="Preset"
          options={PRESETS.map(p => p.name)}
          value={lost ? -1 : chosen}
          onChange={index => {
            cycle.stop()
            pick(index)
          }}
        />
        <CyclePresets cycle={cycle} />
      </div>
      {lost ? <Changed onPutBack={() => pick(chosen)} /> : null}
      <XYPad
        label="Texture"
        x={TEAR}
        y={LAYERS}
        at={at}
        home={home}
        onMove={setAt}
      />
      <label className={styles.caption}>
        Caption
        <input
          type="text"
          value={words}
          maxLength={MAX_WORDS}
          spellCheck={false}
          onChange={e => setWords(e.currentTarget.value)}
        />
      </label>
      <LabDrawing
        name="pinchfont"
        start={START}
        from={from}
        resets={RESETS}
        setup={SETUP}
        jolts={onJolt}
        onChange={controls => {
          board.current = controls
          engine.applyControls({ ...controls, ...look.patch, ...steered(at) })
          keepBench(START, controls)
        }}
      >
        <ChyronBends first="page bus" />
      </LabDrawing>
      <Throws engine={engine} throws={THROWS} />
    </div>
  )
}
