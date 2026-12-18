import { useEffect, useMemo, useRef, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import {
  ChromaKeyBends,
  LabChoice,
  LabSwitch,
  PatchBench,
} from '../../ui/LabDiagram'
import { backingOf } from '../backing'
import { SUFFIX, useForeground } from '../broadcast'
import { cutOutPerson } from '../cutout'
import { slugCodec } from '../hashParams'
import { between, either, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { wobble } from '../looks'
import { useNotice } from '../notice'
import { ThrowButtons } from '../throws'
import { benchFromHash, useHashState } from '../useHashState'
import { XYPad } from '../XYPad'
import { CLIPS, NEBULA_CREDIT } from './chromakeyClips'
import { DrawingBench } from './DrawingBench'
import { Credit } from './photoCredits'

import type { Controls, ModSlot } from '../../core/controls'
import type { LabOption, LabReset } from '../../ui/LabDiagram'
import type { Cutter } from '../cutout'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis } from '../XYPad'

const LAB = 'https://myloveydove.com/videoskillet/lab'

type Clip = (typeof CLIPS)[number]

const OWN = ['your file', 'your camera']
const FILE = CLIPS.length
const CAMERA = CLIPS.length + 1

const BACKING_HUE = 252
const CAMERA_WEDGE = 25
const SAMPLE = { width: 96, height: 72 }
const SAMPLE_RETRY_MS = 300
const NEARLY_GREY = 0.03

const CAMERA_FAILED =
  'The camera did not open. Allow this page to use a camera and pick Your camera again.'
const NEEDS_SECURE = 'This page needs a secure connection to use a camera.'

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
}

const SWAY = {
  synthDelayUs: 6,
  synthAHz: 60,
  synthShape: 2,
  synthJitterUs: 8,
  synthDriftPct: 3,
}

const FROM_B = 2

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

const BORDER = {
  bKeyEdge: 1,
  bKeyEdgeUs: 0.5,
  bKeyEdgeY: 0.7,
  bKeyEdgeHueDeg: 167,
  bKeyEdgeSat: 0.6,
}

const KEY_ON = { bKey: 1 }

const GHOSTS = { ...MIXER_AT_REST, ...FILLS.ghosts, ...BORDER, ...KEY_ON }
const FROZEN = { ...MIXER_AT_REST, ...FILLS.freeze, ...BORDER, ...KEY_ON }

const DELAY_BY_B = {
  synthCvSrc: FROM_B,
  synthDelayUs: 8,
  chromaGain: 2.2,
  crtSat: 1.4,
}

const PATCHES: readonly (LabOption & { mod: readonly ModSlot[] })[] = [
  { label: 'ghosts', patch: GHOSTS, mod: [] },
  { label: 'swaying ghosts', patch: { ...GHOSTS, ...SWAY }, mod: [] },
  {
    label: 'bent ghosts',
    patch: { ...GHOSTS, ...DELAY_BY_B, bKeyFillMixA: 0.3 },
    mod: [DELAY_SWINGS],
  },
  {
    label: 'B bends the nebula',
    patch: { ...MIXER_AT_REST, ...KEY_ON, ...DELAY_BY_B },
    mod: [DELAY_SWINGS],
  },
  { label: 'clean', patch: MIXER_AT_REST, mod: [] },
]

// The controls that tell the patches apart. The store pad's two controls are
// left out, so a patch stays lit while the pad moves them.
const PATCH_IS = ['bKeyFill', 'synthCvSrc', 'synthAHz'] as const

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
  bKeyAcceptDeg: 40,
  bKeySpill: 0.8,
  ...GHOSTS,
}

const INVERTED = 2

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

const RESETS: readonly LabReset[] = [
  { label: 'wheel', keys: ['bKeyHueDeg', 'bKeyAcceptDeg'] },
  { label: 'delay', keys: ['bKeyDelayUs'] },
]

const RELOCK_FRAMES = 45

const colourLockSlipped = () => ({
  burstLock: 0,
  scDetuneKHz: either() * between(0.08, 0.2),
})

function useCamera() {
  const [stream, setStream] = useState<MediaStream | null>(null)
  const notice = useNotice()

  useEffect(() => () => stream?.getTracks().forEach(t => t.stop()), [stream])

  const open = () => {
    if (!window.isSecureContext) notice(NEEDS_SECURE)
    else
      navigator.mediaDevices
        .getUserMedia({ video: true })
        .then(setStream, () => notice(CAMERA_FAILED))
  }

  return { stream, open, close: () => setStream(null) }
}

type Backing = ReturnType<typeof backingOf>

type CutBy = 'person' | 'colour'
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
  bKeyHueDeg: START.bKeyHueDeg,
  bKeyClip: START.bKeyClip,
  bKeyAcceptDeg: START.bKeyAcceptDeg,
}

const PERSON_KEY = { bKeySource: 1, bKeyClip: 0.6, bKeySoft: 0.02 }

type Cutout = 'loading' | 'ready' | 'failed'

const PERSON_READINGS = {
  loading:
    'Loading the person cutout, about 4.5 MB. Deck B shows the picture whole until it arrives.',
  ready:
    'A segmenter finds the person in each frame and hands the keyer their outline on its external key input. The wheel does nothing to this key.',
  failed:
    'The person cutout did not load, so deck B shows the picture whole. Cut by colour still works.',
}

const reading = ({ hueDeg, saturation }: Backing) =>
  `The keyer took its backing from the edges of your picture: hue ${hueDeg}°, saturation ${saturation.toFixed(2)}.${saturation < NEARLY_GREY ? ' That is nearly grey, so the picture’s noise flickers in and out of the key. Cut by person needs no backing.' : ''}`

interface Cut {
  by: CutBy
  backing: Backing | null
}

function DeckB({
  video,
  camera,
  clip,
  onClip,
  file,
  onFile,
  cut,
  onCut,
  cutout,
  patchBench,
}: {
  video: HTMLVideoElement
  camera: ReturnType<typeof useCamera>
  clip: Clip
  onClip: (clip: Clip) => void
  file: string | null
  onFile: (file: string | null) => void
  cut: Cut
  onCut: (cut: Cut) => void
  cutout: Cutout
  patchBench: (patch: Partial<Controls>) => void
}) {
  const [sampling, setSampling] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const live = camera.stream !== null
  const own = live || file !== null

  useEffect(() => {
    let timer = 0
    const sample = () => {
      const found = video.videoWidth > 0 ? sampled(video) : null
      if (found === null) timer = window.setTimeout(sample, SAMPLE_RETRY_MS)
      else {
        patchBench(keyedTo(found))
        onCut({ by: 'colour', backing: found })
      }
    }
    if (own) {
      if (cut.by === 'person') patchBench(PERSON_KEY)
      else {
        patchBench({ ...HUE_KEY, bKeyClip: START.bKeyClip })
        timer = window.setTimeout(sample, SAMPLE_RETRY_MS)
      }
    }
    return () => clearTimeout(timer)
    // oxlint-disable-next-line react/exhaustive-deps
  }, [camera.stream, file, cut.by, sampling])

  return (
    <>
      <div>
        <LabChoice
          name="Deck B"
          options={[...CLIPS.map(c => c.label), ...OWN]}
          focusOnly={[FILE, CAMERA]}
          pressed={index =>
            live
              ? index === CAMERA
              : file !== null
                ? index === FILE
                : CLIPS[index] === clip
          }
          onPick={index => {
            const picked = CLIPS[index]
            if (index === FILE) input.current?.click()
            else if (picked === undefined) {
              onFile(null)
              camera.open()
            } else {
              camera.close()
              onFile(null)
              onClip(picked)
              onCut({ by: cut.by, backing: null })
              patchBench(CLIP_KEY)
            }
          }}
        />
      </div>
      <input
        ref={input}
        type="file"
        accept="video/*"
        aria-label="Your video for deck B"
        hidden
        onChange={e => {
          const picked = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (picked !== undefined) {
            camera.close()
            onCut({ by: cut.by, backing: null })
            onFile(URL.createObjectURL(picked))
          }
        }}
      />
      {own && (
        <>
          <LabChoice
            name="Cut by"
            options={CUT_BY}
            pressed={index => CUT_BY[index] === cut.by}
            onPick={index => onCut({ by: CUT_BY[index]!, backing: null })}
          />
          <p className={styles.padReading}>
            {cut.by === 'person'
              ? PERSON_READINGS[cutout]
              : cut.backing !== null && (
                  <>
                    {reading(cut.backing)}{' '}
                    <button
                      type="button"
                      onClick={() => setSampling(count => count + 1)}
                    >
                      Sample again
                    </button>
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
}: {
  patchBench: (patch: Partial<Controls>) => void
  board: Controls
}) {
  if (board.bKeyFill !== FRAME_STORE || stamping(board)) return null
  const { x, y } = STORE_PAD
  return (
    <XYPad
      label="Frame store"
      x={x}
      y={y}
      at={{ x: board[x.key], y: board[y.key] }}
      onMove={at => patchBench({ [x.key]: at.x, [y.key]: at.y })}
    />
  )
}

export function ChromakeyPanel({ engine, onWhack }: StoryProps) {
  useJolt({ engine, onWhack }, colourLockSlipped, RELOCK_FRAMES)
  useEffect(
    () => () => {
      placed.h = 0
      placed.v = 0
    },
    [],
  )
  const camera = useCamera()
  const [clipAt, setClipAt] = useHashState('clip', slugCodec(CLIP_SLUGS), 0)
  const clip = CLIPS[clipAt]!
  const [cut, setCut] = useState<Cut>({ by: 'person', backing: null })
  const [file, setFile] = useState<string | null>(null)
  const own = camera.stream ?? file
  const [cutout, setCutout] = useState<{
    of: typeof own
    state: Cutout
  }>({ of: null, state: 'loading' })
  const cutter = useMemo<Cutter | null>(
    () =>
      own !== null && cut.by === 'person'
        ? (video, onFrame, onFail) => {
            let told = false
            return cutOutPerson(
              video,
              canvas => {
                if (!told) setCutout({ of: own, state: 'ready' })
                told = true
                onFrame(canvas)
              },
              () => {
                setCutout({ of: own, state: 'failed' })
                onFail()
              },
            ).catch((e: unknown) => {
              setCutout({ of: own, state: 'failed' })
              throw e
            })
          }
        : null,
    [own, cut.by],
  )
  const video = useForeground(
    engine,
    own ?? `${LAB}/${clip.file}${SUFFIX}`,
    cutter,
  )
  useEffect(() => {
    const mod = linkedMod()
    if (mod.length > 0) engine.setModSlots([...mod])
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])
  useEffect(() => {
    engine.retakeFreeze()
  }, [engine, own, clip])
  useEffect(
    () => () => {
      if (file !== null) URL.revokeObjectURL(file)
    },
    [file],
  )
  const credits = (
    <>
      {own === null && (
        <span>
          {clip.credit.what} <a href={clip.credit.href}>{clip.credit.title}</a>{' '}
          by {clip.credit.by},{' '}
          <a href={clip.credit.licenceHref}>{clip.credit.licence}</a>, cut out
          with a matting model and set against a lit green backing.
        </span>
      )}{' '}
      <span>
        Cosmic Cliffs in the Carina Nebula:{' '}
        <a href={NEBULA_CREDIT.url}>{NEBULA_CREDIT.author}</a>
      </span>
    </>
  )
  return (
    <>
      <DrawingBench
        engine={engine}
        name="chromakey"
        start={
          cut.backing === null ? START : { ...START, ...keyedTo(cut.backing) }
        }
        resets={RESETS}
        adapt={withPlace}
      >
        <PatchBench>
          {patchBench => (
            <DeckB
              video={video}
              camera={camera}
              clip={clip}
              onClip={picked => setClipAt(CLIPS.indexOf(picked))}
              file={file}
              onFile={setFile}
              cut={cut}
              onCut={setCut}
              cutout={cutout.of === own ? cutout.state : 'loading'}
              patchBench={patchBench}
            />
          )}
        </PatchBench>
        <ChromaKeyBends />
        <PatchBench>
          {(patchBench, board) => (
            <>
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
              <StorePad patchBench={patchBench} board={board} />
            </>
          )}
        </PatchBench>
      </DrawingBench>
      <Credit>{credits}</Credit>
    </>
  )
}

const ACTIVE_US = 52.66
const ACTIVE_LINES = 480

// Where the reader has dragged deck B to. The picture and the panel both write
// the keyer's board, so the panel lays this over every board it writes.
const placed = { h: 0, v: 0 }

const withPlace = (controls: Controls) => ({
  ...controls,
  bHPosUs: placed.h,
  bVPosLines: placed.v,
})

// Dragging the picture turns the genlock's H and V phase, so deck B and its key
// move together across the house raster and the frame store keeps every place
// the dancer has been. A double click brings deck B home.
export function ChromakeyStage({ engine }: StoryProps) {
  const held = useRef<{ x: number; y: number; h: number; v: number } | null>(
    null,
  )
  const place = (h: number, v: number) => {
    placed.h = h
    placed.v = v
    engine.applyControls({ bHPosUs: h, bVPosLines: v })
  }
  return (
    <div
      className={styles.dragStage}
      aria-label="Drag deck B"
      onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId)
        held.current = { x: e.clientX, y: e.clientY, ...placed }
      }}
      onPointerMove={e => {
        const from = held.current
        if (from === null) return
        const r = e.currentTarget.getBoundingClientRect()
        place(
          from.h + ((e.clientX - from.x) / r.width) * ACTIVE_US,
          Math.round(from.v + ((e.clientY - from.y) / r.height) * ACTIVE_LINES),
        )
      }}
      onPointerUp={() => {
        held.current = null
      }}
      onPointerCancel={() => {
        held.current = null
      }}
      onDoubleClick={() => place(0, 0)}
    />
  )
}
