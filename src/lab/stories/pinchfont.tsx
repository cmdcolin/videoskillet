import { useEffect, useRef, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { ChyronBends, LabDrawing, ToggleButtonGroup } from '../../ui/LabDiagram'
import { Changed } from '../Changed'
import { slugCodec } from '../hashParams'
import { between, either, onJolt, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { BROADCAST, COLOUR_IN_THE_DARK, OLD_SET } from '../looks'
import { holds, STORE_AT_REST, useReopened } from '../reopened'
import { Throws } from '../throws'
import { benchFromHash, keepBench, useHashState } from '../useHashState'
import { pageRows } from './chyronPage'

import type { ControlKey, Controls } from '../../core/controls'
import type { LabReset } from '../../ui/LabDiagram'
import type { Codec } from '../hashParams'
import type { Look } from '../looks'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'

const WORDS = 'TONIGHT AT ELEVEN'
const MAX_WORDS = 20

const CAPTION: Codec<string> = {
  read: text => text.slice(0, MAX_WORDS),
  write: text => text,
}

const START = {
  ...DEFAULT_CONTROLS,
  ...BROADCAST.patch,
  // The letters are the brightest thing on the screen, so they pull the set's
  // supply down and drag the picture beside them sideways.
  ...OLD_SET,
  agc: 0,
  hvSagUs: 18,
  noiseIre: 3,
  cgMix: 1,
  cgX: 0.3,
  cgY: 0.25,
  cgScale: 6,
  cgEdgeX: 6,
  cgEdgeY: 4,
  cgSat: 0.9,
  cgHueDeg: 165,
  cgFill: 112,
  cgPageAddr: 2,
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
    again: 'Bend again',
    keys: ['cgPageAddr', 'cgRomAddr', 'cgRomData', 'cgRomCross'],
    to: { cgPageAddr: 0, cgRomAddr: 0, cgRomData: 0, cgRomCross: 0 },
  },
]

// Where the keyer takes the letters' fill from. Each look sets only controls
// the drawing leaves alone, so the lines held in the drawing stay held.
const FILLS: readonly { slug: string; name: string; look: Look }[] = [
  { slug: 'own', name: 'own colour', look: { patch: {} } },
  {
    slug: 'loop',
    name: 'colour loop',
    look: {
      ...COLOUR_IN_THE_DARK,
      patch: { ...COLOUR_IN_THE_DARK.patch, cgFillFrom: 1 },
    },
  },
]

// Held by hand: the address counters lose count, so huge letters run through
// the font, the font ROM's lines cross, the set loses its holds, and a camera
// films the screen.
const THROWS: readonly Throw[] = [
  {
    name: 'Slip the counter',
    key: 'a',
    peak: {
      cgRomSlip: 2,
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
    peak: { vFreqHz: 55, vHold: 0, hDetuneHz: 500, cgRomSlip: 3 },
    frames: 20,
  },
  {
    name: 'Film the set',
    key: 'f',
    peak: { fbMix: 0.82, fbGain: 1.08, fbZoom: 1.06, fbRotateDeg: 9 },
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
  const [fill, setFill] = useHashState(
    'fill',
    slugCodec(FILLS.map(f => f.slug)),
    0,
  )
  const reopened = useReopened()
  const [from] = useState(() =>
    reopened ? engine.getControls() : benchFromHash(START),
  )
  const board = useRef<Controls>(from)
  const { look } = FILLS[fill]!
  const [lost, setLost] = useState(() => reopened && !holds(from, look.patch))
  const [take, setTake] = useState(0)
  const pick = (index: number) => {
    if (lost) board.current = { ...board.current, ...STORE_AT_REST }
    setFill(index)
    setLost(false)
    setTake(n => n + 1)
  }

  useEffect(() => {
    engine.applyControls({ ...board.current, ...look.patch })
    engine.setModSlots([...(look.mod ?? [])])
    // oxlint-disable-next-line react/exhaustive-deps
  }, [look, take])

  useEffect(() => {
    engine.setCaption(pageRows(words).join('\n'))
    return () => engine.setCaption('')
  }, [engine, words])

  return (
    <div className={styles.drawing}>
      <ToggleButtonGroup
        label="Fill"
        options={FILLS.map(f => f.name)}
        value={lost ? -1 : fill}
        onChange={pick}
      />
      {lost ? <Changed onPutBack={() => pick(fill)} /> : null}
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
          engine.applyControls({ ...controls, ...look.patch })
          keepBench(START, controls)
        }}
      >
        <ChyronBends first="page bus" />
      </LabDrawing>
      <Throws engine={engine} throws={THROWS} />
    </div>
  )
}
