import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../../core/controls'
import {
  Button,
  ChromaKeyBends,
  LabChoice,
  LabSwitch,
  PatchBench,
} from '../../ui/LabDiagram'
import { backingOf } from '../backing'
import { useDeckB } from '../deckB'
import { withDrums } from '../drumMachine'
import { numberCodec, readParamAs, slugCodec } from '../hashParams'
import { between, either, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { FAILING_SET, FIELD_HZ, ROUGH_RAMPS, wobble } from '../looks'
import { Extra, useMore } from '../more'
import {
  ACTIVE_LINES,
  ACTIVE_US,
  DECK_AXLES,
  deckPlace,
  deckTo,
  usePlaceLoop,
} from '../placeLoop'
import { ResetPlace } from '../ResetPlace'
import { ThrowButtons } from '../throws'
import { benchFromHash, useHashState } from '../useHashState'
import { usePress } from '../usePress'
import { XYPad } from '../XYPad'
import { CLIPS } from './chromakeyClips'
import { DrawingBench } from './DrawingBench'
import { homeOf, movingIn, SPINS, STILL } from './keySpins'
import { KeyWheel } from './KeyWheel'
import { kickStamp } from './kickStamp'

import type { Controls, ModSlot } from '../../core/controls'
import type { LabOption, LabReset } from '../../ui/LabDiagram'
import type { CutBy } from '../deckB'
import type { Drums } from '../drumMachine'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis } from '../XYPad'

const BACKING_HUE = 252
const CLIP_WEDGE = 40
const CAMERA_WEDGE = 25
const SAMPLE = { width: 96, height: 72 }
const SAMPLE_RETRY_MS = 300
const NEARLY_GREY = 0.03

const FILLS = {
  backdrop: {
    bKeyFill: 0,
    bKeyFillFraming: 0,
    bKeyFillHueDeg: 0,
    bKeyFillMixA: 0,
    cfbHold: 0,
  },
  freeze: {
    bKeyFill: 3,
    bKeyFillFraming: 1,
    bKeyFillHueDeg: 20,
    bKeyFillMixA: 0,
    cfbHold: 0,
  },
  ghosts: {
    bKeyFill: 2,
    bKeyFillFraming: 1,
    bKeyFillHueDeg: 20,
    bKeyFillMixA: 0,
    cfbHold: 29,
  },
}

const SYNTH_OFF = {
  synthDelayUs: DEFAULT_CONTROLS.synthDelayUs,
  synthCvSrc: DEFAULT_CONTROLS.synthCvSrc,
  synthAHz: DEFAULT_CONTROLS.synthAHz,
  synthShape: DEFAULT_CONTROLS.synthShape,
  synthJitterUs: DEFAULT_CONTROLS.synthJitterUs,
  synthDriftPct: DEFAULT_CONTROLS.synthDriftPct,
  synthBHz: DEFAULT_CONTROLS.synthBHz,
  synthMix: DEFAULT_CONTROLS.synthMix,
  synthDirt: DEFAULT_CONTROLS.synthDirt,
}

// The set keeps a plain sync circuit here, because a slower one pulls the slabs
// back into line.
const SLABS = {
  syncSlicer: 0,
  hHold: 0.35,
  agc: 0,
  synthDelayUs: 8,
  synthAHz: 4 * FIELD_HZ,
  ...ROUGH_RAMPS,
}

const FROM_B = 2

const OPENS_ON = CLIPS.findIndex(c => c.label === 'ice dance')

const FRAME_STORE = 2
const FREEZE = 3
const STAMP_FRAMES = 3

const DELAY_SWINGS = wobble(2, 'synthDelayUs', 'lorenz', 0.25, 0.3, [0, 20])

const MIXER_AT_REST = {
  aGain: DEFAULT_CONTROLS.aGain,
  bGain: 1,
  bGenlock: 1,
  bDetuneHz: DEFAULT_CONTROLS.bDetuneHz,
  bLineHz: DEFAULT_CONTROLS.bLineHz,
  chromaGain: 1.4,
  crtSat: 1.2,
  noiseIre: DEFAULT_CONTROLS.noiseIre,
  ycDelayNs: DEFAULT_CONTROLS.ycDelayNs,
  fbMix: DEFAULT_CONTROLS.fbMix,
  fbRotateDeg: DEFAULT_CONTROLS.fbRotateDeg,
  fbGain: DEFAULT_CONTROLS.fbGain,
  fbFocus: DEFAULT_CONTROLS.fbFocus,
  cfbMix: DEFAULT_CONTROLS.cfbMix,
  cfbGain: DEFAULT_CONTROLS.cfbGain,
  cfbDelayUs: DEFAULT_CONTROLS.cfbDelayUs,
  cfbLines: DEFAULT_CONTROLS.cfbLines,
  cfbKey: DEFAULT_CONTROLS.cfbKey,
  cfbKeyLevel: DEFAULT_CONTROLS.cfbKeyLevel,
  cfbKeySoft: DEFAULT_CONTROLS.cfbKeySoft,
  cfbRing: DEFAULT_CONTROLS.cfbRing,
  cfbRingSrc: DEFAULT_CONTROLS.cfbRingSrc,
  cfbCarrierKHz: DEFAULT_CONTROLS.cfbCarrierKHz,
  cfbGenlock: DEFAULT_CONTROLS.cfbGenlock,
  cfbFraming: DEFAULT_CONTROLS.cfbFraming,
  cfbReturn: DEFAULT_CONTROLS.cfbReturn,
  bWanderUs: DEFAULT_CONTROLS.bWanderUs,
  bCaptureUs: DEFAULT_CONTROLS.bCaptureUs,
  bKeyEdge: 0,
  ...SYNTH_OFF,
  ...FILLS.backdrop,
}

// The keyed picture goes onto a worn tape and into a set whose supply sags, so
// the key's hard edges break up and the copies ripple.
const TAPED = { ...FAILING_SET, hvSagUs: 14, chromaGain: 1.9, crtSat: 1.3 }

// What takes the tape and the failing set off again.
const UNTAPED = Object.fromEntries(
  CONTROL_KEYS.filter(key => key in TAPED && !(key in MIXER_AT_REST)).map(
    key => [key, DEFAULT_CONTROLS[key]],
  ),
)

const BORDER = {
  bKeyEdge: 1,
  bKeyEdgeUs: 0.5,
  bKeyEdgeY: 0.7,
  bKeyEdgeHueDeg: 167,
  bKeyEdgeSat: 0.6,
}

const KEY_ON = { bKey: 1 }

const GHOSTS = {
  ...MIXER_AT_REST,
  ...TAPED,
  ...FILLS.ghosts,
  ...BORDER,
  ...KEY_ON,
}
const FROZEN = {
  ...MIXER_AT_REST,
  ...TAPED,
  ...FILLS.freeze,
  ...BORDER,
  ...KEY_ON,
}

const DELAY_BY_B = {
  synthCvSrc: FROM_B,
  synthDelayUs: 8,
  chromaGain: 2.2,
  crtSat: 1.4,
}

const PATCHES: readonly (LabOption & { mod: readonly ModSlot[] })[] = [
  { label: 'ghosts', patch: GHOSTS, mod: [] },
  { label: 'torn ghosts', patch: { ...GHOSTS, ...SLABS }, mod: [] },
  {
    label: 'bent ghosts',
    patch: { ...GHOSTS, ...DELAY_BY_B, bKeyFillMixA: 0.3 },
    mod: [DELAY_SWINGS],
  },
  {
    label: 'dancer bends the nebula',
    patch: { ...MIXER_AT_REST, ...TAPED, ...KEY_ON, ...DELAY_BY_B },
    mod: [DELAY_SWINGS],
  },
  { label: 'clean', patch: { ...MIXER_AT_REST, ...UNTAPED }, mod: [] },
]

// The controls that tell the patches apart. The store pad's two controls are
// left out, so a patch stays lit while the pad moves them. The store's loop
// level is in: while another experiment runs its loop through the frame store,
// no patch is lit, and picking one takes the store back.
const PATCH_IS = ['bKeyFill', 'synthCvSrc', 'synthAHz', 'cfbMix'] as const

// The frame store's two knobs while it is the fill: how many frames it holds
// each recording for, kept odd so every recording lands on one colour frame,
// and how far its hue trim turns what it holds at each recording. The turn
// stops at 45° because the whole fill jumps hue at every recording, up to 15
// times a second.
const STORE_PAD: { x: PadAxis; y: PadAxis } = {
  x: {
    key: 'cfbHold',
    low: 'few copies',
    high: 'many copies',
    min: 59,
    max: 3,
    step: 2,
  },
  y: {
    key: 'bKeyFillHueDeg',
    low: 'colour holds',
    high: 'colour turns',
    min: 0,
    max: 45,
    step: 1,
  },
}

// While Smear is held the store records every frame and turns a little each
// time, so the dancer paints a rainbow smear into the fill. When it is let go
// the store goes back to its patch and keeps the smear: a held frame holds it,
// and ghosts record over it.
const SMEAR: Throw = {
  name: 'Smear',
  key: 'a',
  peak: {
    bKeyFill: FRAME_STORE,
    cfbHold: 0,
    bKeyFillHueDeg: 6,
    bKeyFillFraming: 1,
  },
  frames: 1,
}

const START = {
  ...DEFAULT_CONTROLS,
  bKeyHueDeg: BACKING_HUE,
  bKeyAcceptDeg: CLIP_WEDGE,
  bKeySpill: 0.8,
  ...GHOSTS,
}

const INVERTED = 2

const SPIN_CODEC = slugCodec(SPINS.map(s => s.slug))
const SPEED_CODEC = numberCodec(0.25, 4)

const CLIP_HOME = {
  hue: BACKING_HUE,
  width: CLIP_WEDGE,
  edge: BORDER.bKeyEdgeHueDeg,
}

// The wheel's spin, read off the address, for the link to the app.
export const chromakeyMoving = () =>
  movingIn(
    SPINS[readParamAs('spin', SPIN_CODEC, STILL)]!.slug,
    readParamAs('speed', SPEED_CODEC, 1),
    CLIP_HOME,
  )

const CLIP_SLUGS = CLIPS.map(c => c.label.replace(' ', '-'))

// The modulation that goes with the patch a linked bench was left on, which
// the bench's controls alone do not carry.
const linkedMod = () => {
  const board = benchFromHash(START)
  return (
    PATCHES.find(({ patch }) =>
      PATCH_IS.every(
        key => patch[key] === undefined || patch[key] === board[key],
      ),
    )?.mod ?? []
  )
}

const KEYER: readonly LabOption[] = [
  { label: 'off', patch: { bKey: 0 } },
  { label: 'on', patch: KEY_ON },
  { label: 'inverted', patch: { bKey: -1 } },
]

const RESETS: readonly LabReset[] = [{ label: 'delay', keys: ['bKeyDelayUs'] }]

const RELOCK_FRAMES = 45

const colourLockSlipped = () => ({
  burstLock: 0,
  scDetuneKHz: either() * between(0.08, 0.2),
})

type Backing = ReturnType<typeof backingOf>

const CUT_BY: readonly CutBy[] = ['person', 'colour']

const sampled = (video: HTMLVideoElement) => {
  const canvas = new OffscreenCanvas(SAMPLE.width, SAMPLE.height)
  const g = canvas.getContext('2d', { willReadFrequently: true })
  if (g === null) return null
  g.drawImage(video, 0, 0, SAMPLE.width, SAMPLE.height)
  const { data } = g.getImageData(0, 0, SAMPLE.width, SAMPLE.height)
  return backingOf(data, SAMPLE.width, SAMPLE.height)
}

const keyedTo = ({ hueDeg, clip }: Backing) => ({
  bKeyHueDeg: hueDeg,
  bKeyClip: clip,
  bKeyAcceptDeg: CAMERA_WEDGE,
})

const HUE_KEY = { bKeySource: 0, bKeySoft: START.bKeySoft }

const CLIP_KEY = {
  ...HUE_KEY,
  bHueDeg: START.bHueDeg,
  bKeyHueDeg: START.bKeyHueDeg,
  bKeyClip: START.bKeyClip,
  bKeyAcceptDeg: START.bKeyAcceptDeg,
}

const PERSON_KEY = {
  bKeySource: 1,
  bKeyClip: 0.6,
  bKeySoft: 0.02,
  bHueDeg: START.bHueDeg,
  bKeyEdgeHueDeg: BORDER.bKeyEdgeHueDeg,
}

const PERSON_READINGS = {
  loading:
    'Loading the person cutout, about 4.5 MB. The second picture shows whole until it arrives.',
  ready:
    'A segmenter finds the person in each frame and hands the keyer their outline on its external key input. The colour wheel comes back when you cut by colour.',
  failed:
    'The person cutout did not load, so the second picture shows whole. Cut by colour still works.',
}

const reading = ({ hueDeg, saturation }: Backing) =>
  `The keyer took its backing from the edges of your picture: hue ${hueDeg}°, saturation ${saturation.toFixed(2)}.${saturation < NEARLY_GREY ? ' That is nearly grey, so the picture’s noise flickers in and out of the key. Cut by person needs no backing.' : ''}`

function DeckBChoice({
  backing,
  onBacking,
  patchBench,
}: {
  backing: Backing | null
  onBacking: (backing: Backing | null) => void
  patchBench: (patch: Partial<Controls>) => void
}) {
  const deck = useDeckB()
  const { spec, video } = deck
  const [sampling, setSampling] = useState(0)
  const own = spec?.kind === 'camera' || spec?.kind === 'file' ? spec : null
  const cutBy: CutBy = own?.cut ?? 'person'

  useEffect(() => {
    let timer = 0
    const sample = () => {
      const found =
        video !== null && video.videoWidth > 0 ? sampled(video) : null
      if (found === null) timer = window.setTimeout(sample, SAMPLE_RETRY_MS)
      else {
        patchBench(keyedTo(found))
        onBacking(found)
      }
    }
    if (own !== null) {
      if (own.cut === 'person') patchBench(PERSON_KEY)
      else {
        patchBench({ ...HUE_KEY, bKeyClip: START.bKeyClip })
        timer = window.setTimeout(sample, SAMPLE_RETRY_MS)
      }
    }
    return () => clearTimeout(timer)
    // oxlint-disable-next-line react/exhaustive-deps
  }, [own, video, sampling])

  // B is picked in the header. A keyed clip brings its own key with it, and
  // any new picture drops the backing read off the one before.
  const shown = useRef(spec)
  useEffect(() => {
    if (shown.current === spec) return
    shown.current = spec
    onBacking(null)
    if (spec?.kind === 'clip') patchBench(CLIP_KEY)
    // oxlint-disable-next-line react/exhaustive-deps
  }, [spec])

  return (
    <>
      {own !== null && (
        <>
          <LabChoice
            name="Cut by"
            options={CUT_BY}
            pressed={index => CUT_BY[index] === cutBy}
            onPick={index => {
              onBacking(null)
              deck.set({ ...own, cut: CUT_BY[index]! })
            }}
          />
          <p className={styles.padReading}>
            {cutBy === 'person'
              ? PERSON_READINGS[deck.cutout]
              : backing !== null && (
                  <>
                    {reading(backing)}{' '}
                    <Button
                      type="button"
                      onClick={() => setSampling(count => count + 1)}
                    >
                      Sample again
                    </Button>
                  </>
                )}
          </p>
        </>
      )}
    </>
  )
}

const stamping = ({ bKeyFill, cfbHold }: Controls) =>
  bKeyFill === FRAME_STORE && cfbHold === FILLS.freeze.cfbHold

// Stamp, Smear and Clear are actions on the frame store, so they sit on a line
// of their own under the patches and never light. Smear and Clear work only
// while the store is the fill, and Clear keeps its place while there is
// nothing to clear.
function StoreKeys({
  engine,
  patchBench,
  board,
}: {
  engine: StoryProps['engine']
  patchBench: (patch: Partial<Controls>) => void
  board: Controls
}) {
  const pending = useRef(0)

  useEffect(() => () => cancelAnimationFrame(pending.current), [])

  const after = (frames: number, then: () => void) => {
    pending.current = requestAnimationFrame(() =>
      frames > 1 ? after(frames - 1, then) : then(),
    )
  }

  return (
    <div className={styles.storeLine}>
      <span className={styles.storeName}>Frame store</span>
      <div className={styles.storeKeys}>
        <button
          type="button"
          className={styles.storeKey}
          onClick={() => {
            cancelAnimationFrame(pending.current)
            engine.setModSlots([])
            if (engine.getControls().bKeyFill < FRAME_STORE) patchBench(FROZEN)
            else {
              patchBench({ ...FROZEN, bKeyFill: FRAME_STORE })
              after(STAMP_FRAMES, () => {
                if (stamping(engine.getControls()))
                  patchBench({ bKeyFill: FREEZE })
              })
            }
          }}
        >
          Stamp
        </button>
        <ThrowButtons
          engine={engine}
          throws={board.bKeyFill >= FRAME_STORE ? [SMEAR] : []}
        />
        <button
          type="button"
          className={styles.storeKey}
          disabled={board.bKeyFill < FRAME_STORE}
          onClick={() => {
            cancelAnimationFrame(pending.current)
            if (stamping(engine.getControls())) patchBench({ bKeyFill: FREEZE })
            engine.retakeFreeze()
          }}
        >
          Clear
        </button>
      </div>
    </div>
  )
}

// The store pad shows while the store records the keyed picture as the fill,
// which a held frame does not.
function StorePad({
  patchBench,
  board,
  folded,
}: {
  patchBench: (patch: Partial<Controls>) => void
  board: Controls
  folded: boolean
}) {
  if (board.bKeyFill !== FRAME_STORE || stamping(board)) return null
  const { x, y } = STORE_PAD
  return (
    <XYPad
      label="Frame store"
      folded={folded}
      x={x}
      y={y}
      at={{ x: board[x.key], y: board[y.key] }}
      home={{ x: START[x.key], y: START[y.key] }}
      onMove={at => patchBench({ [x.key]: at.x, [y.key]: at.y })}
    />
  )
}

function Chromakey({ engine, onWhack, drums }: StoryProps & { drums: Drums }) {
  useJolt({ engine, onWhack }, colourLockSlipped, RELOCK_FRAMES)
  const more = useMore()
  const deck = useDeckB()
  // A link from before the page kept what is on B names the dancer in `clip=`,
  // which is now the clip on A.
  const [clipAt] = useState(() =>
    readParamAs('clip', slugCodec(CLIP_SLUGS), OPENS_ON),
  )
  const [backing, setBacking] = useState<Backing | null>(null)
  const [spin, setSpin] = useHashState('spin', SPIN_CODEC, STILL)
  const [speed, setSpeed] = useHashState('speed', SPEED_CODEC, 1)
  const byPerson =
    (deck.spec?.kind === 'camera' || deck.spec?.kind === 'file') &&
    deck.spec.cut === 'person'
  const spinning = spin !== STILL && !byPerson
  const home =
    backing === null
      ? CLIP_HOME
      : { ...CLIP_HOME, hue: backing.hueDeg, width: CAMERA_WEDGE }
  // The next experiment gets the wheel at rest, not where a spin left it.
  const leave = useEffectEvent(() => {
    if (spinning) engine.applyControls(homeOf(home))
  })
  useEffect(() => () => leave(), [])
  useEffect(() => {
    if (deck.spec === null) deck.set({ kind: 'clip', clip: clipAt })
    const mod = linkedMod()
    if (mod.length > 0) engine.setModSlots([...mod])
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])
  useEffect(() => {
    engine.retakeFreeze()
  }, [engine, deck.spec])
  return (
    <>
      <DrawingBench
        engine={engine}
        name="chromakey"
        start={backing === null ? START : { ...START, ...keyedTo(backing) }}
        resets={RESETS}
        adapt={controls => {
          const { bHPosUs, bVPosLines } = engine.getControls()
          return { ...controls, bHPosUs, bVPosLines }
        }}
      >
        <PatchBench>
          {patchBench => (
            <DeckBChoice
              backing={backing}
              onBacking={setBacking}
              patchBench={patchBench}
            />
          )}
        </PatchBench>
        <PatchBench>
          {(patchBench, board) => (
            <>
              {!byPerson && (
                <KeyWheel
                  board={board}
                  home={home}
                  spin={spin}
                  speed={speed}
                  onSpin={setSpin}
                  onSpeed={setSpeed}
                  onKick={kickStamp(engine, drums)}
                  drums={drums}
                  patchBench={patchBench}
                />
              )}
              <LabSwitch
                name="Patch"
                options={PATCHES}
                by={PATCH_IS}
                onPick={index => {
                  engine.setModSlots([...PATCHES[index]!.mod])
                  engine.retakeFreeze()
                }}
              />
              <StoreKeys
                engine={engine}
                patchBench={patchBench}
                board={board}
              />
              <StorePad patchBench={patchBench} board={board} folded={!more} />
              <ResetPlace
                engine={engine}
                of="dancer"
                from={deckPlace}
                axles={DECK_AXLES}
                label="Reset position"
                folded={!more}
                home={{ bHPosUs: 0, bVPosLines: 0 }}
              />
              <Extra>
                <div className={styles.row}>
                  <p className={styles.stickHint}>
                    Drag the picture to move the dancer.
                  </p>
                </div>
                <LabSwitch
                  name="Keyer"
                  options={KEYER}
                  onPick={index => {
                    const { bKeyFill } = engine.getControls()
                    if (index === INVERTED && bKeyFill >= FRAME_STORE)
                      patchBench(FILLS.backdrop)
                    if (bKeyFill !== FREEZE) engine.retakeFreeze()
                  }}
                />
              </Extra>
            </>
          )}
        </PatchBench>
        <Extra>
          <div className={styles.keyPath}>
            <ChromaKeyBends />
          </div>
        </Extra>
      </DrawingBench>
    </>
  )
}

export const ChromakeyPanel = withDrums(Chromakey)

// One press of an arrow key moves deck B this far.
const NUDGE_US = 1
const NUDGE_LINES = 6

// Dragging the picture turns the genlock's H and V phase, so deck B and its key
// move together across the house raster and the frame store keeps every place
// the dancer has been. A double click brings deck B home.
export function ChromakeyStage({ engine }: StoryProps) {
  const held = useRef<{ x: number; y: number; h: number; v: number } | null>(
    null,
  )
  const loop = usePlaceLoop(engine, to => engine.applyControls(deckTo(to)))
  const place = (h: number, v: number) => {
    engine.applyControls({ bHPosUs: h, bVPosLines: v })
    loop.hand(deckPlace(engine.getControls()))
  }
  const { ref, handlers } = usePress<HTMLDivElement>({
    down: hand => {
      loop.hand(deckPlace(engine.getControls()))
      const { bHPosUs, bVPosLines } = engine.getControls()
      held.current = {
        x: hand.clientX,
        y: hand.clientY,
        h: bHPosUs,
        v: bVPosLines,
      }
    },
    move: (hand, el) => {
      const from = held.current
      if (from === null) return
      const r = el.getBoundingClientRect()
      place(
        from.h + ((hand.clientX - from.x) / r.width) * ACTIVE_US,
        Math.round(
          from.v + ((hand.clientY - from.y) / r.height) * ACTIVE_LINES,
        ),
      )
    },
  })
  return (
    <div
      ref={ref}
      className={styles.dragStage}
      role="application"
      aria-roledescription="second picture"
      aria-label="Drag the second picture"
      tabIndex={0}
      onKeyDown={e => {
        const d = {
          ArrowLeft: [-1, 0],
          ArrowRight: [1, 0],
          ArrowUp: [0, -1],
          ArrowDown: [0, 1],
        }[e.key]
        if (d === undefined) return
        e.preventDefault()
        const { bHPosUs, bVPosLines } = engine.getControls()
        place(bHPosUs + d[0]! * NUDGE_US, bVPosLines + d[1]! * NUDGE_LINES)
      }}
      {...handlers}
      onDoubleClick={() => place(0, 0)}
    />
  )
}
