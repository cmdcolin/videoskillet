import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { clamp } from '../../core/math'
import {
  Button,
  ChyronBends,
  LabDrawing,
  ToggleButtonGroup,
  useMediaQuery,
} from '../../ui/LabDiagram'
import { Changed } from '../Changed'
import {
  keepParamAs,
  numberCodec,
  pointCodec,
  readParamAs,
  slugCodec,
} from '../hashParams'
import { between, either, onJolt, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { BROADCAST } from '../looks'
import { CyclePresets } from '../LoopButton'
import { Extra } from '../more'
import { useNotice } from '../notice'
import { Range } from '../Range'
import { holds, STORE_AT_REST, useReopened } from '../reopened'
import { Throws } from '../throws'
import { benchFromHash, keepBench, useHashState } from '../useHashState'
import { usePresetCycle } from '../usePresetCycle'
import { articleUrl, randomArticle } from '../wiki'
import { XYPad } from '../XYPad'
import {
  BLANK,
  DRAWING,
  drawingBoardFor,
  GLASSES,
  pageOf,
  stroked,
  TOOLS,
  useDrawingBoard,
} from './blockDrawing'
import { drawnAt, DRAWN_BLOCK, programme, SCROLLS, SIZE } from './chyronPage'
import { Credit } from './photoCredits'

import type { ControlKey, Controls } from '../../core/controls'
import type { LabReset } from '../../ui/LabDiagram'
import type { Codec } from '../hashParams'
import type { Look } from '../looks'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PressAt } from '../usePress'
import type { PadAxis, PadPoint } from '../XYPad'
import type { Block, Drawing } from './blockDrawing'

const WORDS =
  'TONIGHT AT ELEVEN. THE GIRL WHO LOOKED BACK. THEN THE WEATHER, AND A LATE FILM.'
const MAX_WORDS = 600

const CAPTION: Codec<string> = {
  read: text => text.slice(0, MAX_WORDS),
  write: text => text,
}

const SCROLL = slugCodec(SCROLLS)

const LOST_WORDS = 'Wikipedia did not answer. Try again in a moment.'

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
  cgScale: SIZE.home,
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

// Solid letters lie over the picture. Windows are holes in a black screen, and the
// picture is what shows through them. The edge is a shadow on the picture, so a
// window has none.
const CUTS = ['solid', 'windows'] as const
type Cut = (typeof CUTS)[number]
const MOST_TRAIL = 4

const cutAs = (cut: number, trail: number) => ({
  ...(CUTS[cut] === 'windows'
    ? { cgInvert: 1, cgEdgeX: 0, cgEdgeY: 0 }
    : { cgInvert: 0, cgEdgeX: START.cgEdgeX, cgEdgeY: START.cgEdgeY }),
  cgTrailS: trail,
  cgTrailGrain: 1,
})

const SHOWS = ['words', 'drawing'] as const
const DRIFTS = ['still', 'drift'] as const
const MOST_UNDOS = 40
const NOT_MOVED = { x: 0, y: 0 }
const MOVED = pointCodec(numberCodec(-1, 1), numberCodec(-1, 1))

// Each look sets only controls the drawing leaves alone, so the lines held in the
// drawing stay held. `home` is where the pad starts.
const PRESETS: readonly {
  slug: string
  name: string
  home: PadPoint
  look: Look
  trail?: number
  cut?: Cut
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
    // White, because what an older letter leaves is a big part of the picture.
    slug: 'trails',
    name: 'trails',
    home: { x: 82, y: 0 },
    look: { patch: { ...TORN, cgSat: 0, cgFill: 105 } },
    trail: 1.2,
  },
  {
    slug: 'windows',
    name: 'windows',
    home: { x: 78, y: 0 },
    look: { patch: TORN },
    trail: 2.5,
    cut: 'windows',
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

// A knock makes the address counter lose count and the picture jump once.
const counterSlipped = () => ({
  cgRomSlip: either() * between(0.3, 0.8),
  cgRomLineSlip: either() * between(0.05, 0.1),
  vFreqHz: 57,
  vHold: 0,
})

export function PinchfontPanel({ engine, onWhack }: StoryProps) {
  useJolt({ engine, onWhack }, counterSlipped)

  const [words, setWords] = useHashState('caption', CAPTION, WORDS)
  // The article the words came from, until a hand edits them.
  const [article, setArticle] = useHashState('article', CAPTION, '')
  const [asking, setAsking] = useState(false)
  const notice = useNotice()
  const still = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [scroll, setScroll] = useHashState(
    'scroll',
    SCROLL,
    SCROLLS.indexOf(still ? 'still' : 'roll'),
  )
  const [size, setSize] = useHashState(
    'size',
    numberCodec(SIZE.min, SIZE.max),
    SIZE.home,
  )
  const [chosen, setChosen] = useHashState(
    'fill',
    slugCodec(PRESETS.map(p => p.slug)),
    0,
  )
  const { look, home } = PRESETS[chosen]!
  const [at, setAt] = useHashState('pad', AT, home, () =>
    onPad(engine.getControls()),
  )
  const [cut, setCut] = useHashState('cut', slugCodec(CUTS), 0)
  const [trail, setTrail] = useHashState('trail', numberCodec(0, MOST_TRAIL), 0)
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
    setCut(CUTS.indexOf(PRESETS[index]!.cut ?? 'solid'))
    setTrail(PRESETS[index]!.trail ?? 0)
    setLost(false)
    setTake(n => n + 1)
  }
  const cycle = usePresetCycle(() => pick((chosen + 1) % PRESETS.length))

  const [show, setShow] = useHashState('show-on', slugCodec(SHOWS), 0)
  const drawn = SHOWS[show] === 'drawing'
  const [drawing, setDrawing] = useHashState('drawing', DRAWING, GLASSES)
  const [drift, setDrift] = useHashState('drift', slugCodec(DRIFTS), 0)
  const [past, setPast] = useState<readonly Drawing[]>([])
  const pad = drawingBoardFor(engine)
  const { tool } = useDrawingBoard(pad)
  useEffect(() => {
    pad.set({ on: drawn })
    return () => pad.set({ on: false })
  }, [pad, drawn])
  // Where a hand has moved it to goes in the address with the rest.
  useEffect(() => {
    pad.set({ at: readParamAs('moved', MOVED, NOT_MOVED) })
    return pad.subscribe(() =>
      keepParamAs('moved', MOVED, NOT_MOVED, pad.get().at),
    )
  }, [pad])
  const keep = () => setPast(all => [...all, drawing].slice(-MOST_UNDOS))
  const onStroke = useEffectEvent((start: Block, to: Block, first: boolean) => {
    if (tool === 'move') return
    if (first) keep()
    setDrawing(now => stroked(now, start, to, tool))
  })
  useEffect(
    () => pad.onStroke((start, to, first) => onStroke(start, to, first)),
    [pad],
  )

  // Where the words stand, which moves with every frame while they scroll.
  const where = useRef<Partial<Controls>>({})
  // How far through its lap the scroll is, so a new size goes on from there.
  const gone = useRef(0)
  useEffect(() => {
    gone.current = 0
  }, [words, scroll])
  useEffect(() => {
    if (drawn) return undefined
    const { lap, at: pageAt } = programme(SCROLLS[scroll]!, words, size)
    let last: number | null = null
    let written: string | null = null
    const draw = () => {
      const now = performance.now()
      // A page that was in the background goes on from where it was.
      const passed = last === null ? 0 : Math.min(now - last, 100) / 1000
      gone.current = (gone.current + passed / lap) % 1
      last = now
      const page = pageAt(gone.current * lap)
      if (page.text !== written) engine.setCaption(page.text)
      written = page.text
      where.current = page.where
      engine.applyControls(page.where)
    }
    draw()
    return SCROLLS[scroll] === 'still'
      ? undefined
      : engine.audioState.onFrame(draw)
  }, [engine, scroll, words, size, drawn])

  useEffect(() => {
    if (drawn) engine.setPage(pageOf(drawing))
  }, [engine, drawn, drawing])
  const drifted = useRef(0)
  useEffect(() => {
    if (!drawn) return undefined
    let last: number | null = null
    const draw = () => {
      const now = performance.now()
      const { at: moved, held } = pad.get()
      if (last !== null && DRIFTS[drift] === 'drift' && !held)
        drifted.current += Math.min(now - last, 100) / 1000
      last = now
      const page = drawnAt(moved, drifted.current)
      where.current = page
      pad.place(page)
      engine.applyControls(page)
    }
    draw()
    return engine.audioState.onFrame(draw)
  }, [engine, drawn, drift, pad])
  useEffect(() => () => engine.setCaption(''), [engine])

  const ask = async () => {
    setAsking(true)
    try {
      const found = await randomArticle(MAX_WORDS)
      setWords(found.text)
      setArticle(found.title)
    } catch {
      notice(LOST_WORDS)
    }
    setAsking(false)
  }

  useEffect(() => {
    engine.applyControls({
      ...board.current,
      ...look.patch,
      ...steered(at),
      ...cutAs(cut, trail),
      ...where.current,
    })
    engine.setModSlots([...(look.mod ?? [])])
    // oxlint-disable-next-line react/exhaustive-deps
  }, [look, take])

  useEffect(() => {
    engine.applyControls({ ...steered(at), ...cutAs(cut, trail) })
  }, [engine, at, cut, trail])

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
      <div className={styles.row}>
        <span className={styles.lineLabel} aria-hidden="true">
          Show
        </span>
        <ToggleButtonGroup
          label="Show"
          options={[...SHOWS]}
          value={show}
          onChange={setShow}
        />
      </div>
      {drawn ? (
        <>
          <div className={styles.row}>
            <ToggleButtonGroup
              label="Draw with"
              options={[...TOOLS]}
              value={TOOLS.indexOf(tool)}
              onChange={i => pad.set({ tool: TOOLS[i]! })}
            />
            <Button
              type="button"
              disabled={past.length === 0}
              onClick={() => {
                setDrawing(past.at(-1)!)
                setPast(past.slice(0, -1))
              }}
            >
              Undo
            </Button>
            <Button
              type="button"
              onClick={() => {
                keep()
                setDrawing(BLANK)
              }}
            >
              Clear
            </Button>
          </div>
          <p className={styles.stickHint}>Draw on the picture.</p>
        </>
      ) : (
        <>
          <div className={styles.row}>
            <label className={styles.caption}>
              Caption
              <input
                type="text"
                value={words}
                maxLength={MAX_WORDS}
                spellCheck={false}
                onChange={e => {
                  setWords(e.currentTarget.value)
                  setArticle('')
                }}
              />
            </label>
          </div>
          {article === '' ? null : (
            <Credit>
              Words: <a href={articleUrl(article)}>{article}</a> on Wikipedia,{' '}
              <a href="https://creativecommons.org/licenses/by-sa/4.0">
                CC BY-SA 4.0
              </a>
            </Credit>
          )}
        </>
      )}
      <XYPad
        label="Texture"
        x={TEAR}
        y={LAYERS}
        at={at}
        home={home}
        onMove={setAt}
      />
      <Throws engine={engine} throws={THROWS} />
      {lost ? <Changed onPutBack={() => pick(chosen)} /> : null}
      <Extra>
        <div className={styles.row}>
          <span className={styles.lineLabel} aria-hidden="true">
            Letters
          </span>
          <ToggleButtonGroup
            label="Cut as"
            options={[...CUTS]}
            value={cut}
            onChange={setCut}
          />
        </div>
        {drawn ? (
          <div className={styles.row}>
            <span className={styles.lineLabel} aria-hidden="true">
              Drawing
            </span>
            <ToggleButtonGroup
              label="Drawing"
              options={[...DRIFTS]}
              value={drift}
              onChange={setDrift}
            />
          </div>
        ) : (
          <>
            <label className={styles.fader}>
              Text size
              <Range
                min={SIZE.min}
                max={SIZE.max}
                step={SIZE.step}
                value={size}
                onTurn={setSize}
              />
            </label>
            <div className={styles.row}>
              <span className={styles.lineLabel} aria-hidden="true">
                Scroll
              </span>
              <ToggleButtonGroup
                label="Scroll"
                options={[...SCROLLS]}
                value={scroll}
                onChange={setScroll}
              />
            </div>
            <div className={styles.row}>
              <Button
                type="button"
                disabled={asking}
                onClick={() => void ask()}
              >
                {asking ? 'Asking Wikipedia…' : 'Random Wikipedia'}
              </Button>
            </div>
          </>
        )}
        <label className={styles.fader}>
          Trail
          <Range
            min={0}
            max={MOST_TRAIL}
            step={0.05}
            value={trail}
            onTurn={setTrail}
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
            engine.applyControls({
              ...controls,
              ...look.patch,
              ...steered(at),
              ...cutAs(cut, trail),
              ...where.current,
            })
            keepBench(START, controls)
          }}
        >
          <ChyronBends first="page bus" />
        </LabDrawing>
      </Extra>
    </div>
  )
}

// The picture takes the pen while a drawing is up. A finger draws at once, so the
// page scrolls from everywhere else.
export function PinchfontStage({ engine }: StoryProps) {
  const pad = drawingBoardFor(engine)
  const { on, tool } = useDrawingBoard(pad)
  const last = useRef<{ block: Block; x: number; y: number } | null>(null)
  if (!on) return null
  const placed = (
    hand: Pick<PressAt, 'clientX' | 'clientY'>,
    el: HTMLDivElement,
  ) => {
    const r = el.getBoundingClientRect()
    const x = (hand.clientX - r.left) / r.width
    const y = (hand.clientY - r.top) / r.height
    const corner = pad.corner()
    return {
      x,
      y,
      block: {
        x: Math.floor((x - corner.cgX) / DRAWN_BLOCK.across),
        y: Math.floor((y - corner.cgY) / DRAWN_BLOCK.down),
      },
    }
  }
  const go = (
    hand: Pick<PressAt, 'clientX' | 'clientY'>,
    el: HTMLDivElement,
    first: boolean,
  ) => {
    const to = placed(hand, el)
    const from = first ? to : (last.current ?? to)
    last.current = to
    if (tool === 'move') {
      const { at } = pad.get()
      pad.set({
        at: { x: at.x + to.x - from.x, y: at.y + to.y - from.y },
      })
    } else pad.stroke(from.block, to.block, first)
  }
  return (
    <div
      className={styles.drawStage}
      data-tool={tool}
      role="application"
      aria-label="Draw on the picture"
      onPointerDown={e => {
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        pad.set({ held: true })
        go(e, e.currentTarget, true)
      }}
      onPointerMove={e => {
        if (pad.get().held) go(e, e.currentTarget, false)
      }}
      onPointerUp={() => pad.set({ held: false })}
      onPointerCancel={() => pad.set({ held: false })}
    />
  )
}
