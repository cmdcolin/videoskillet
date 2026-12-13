import { useEffect, useMemo, useRef, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import {
  ChromaKeyBends,
  LabChoice,
  LabSwitch,
  PatchBench,
} from '../../ui/LabDiagram'
import { backingOf } from '../backing'
import { SUFFIX, useBackdrop, useForeground } from '../broadcast'
import { cutOutPerson } from '../cutout'
import { between, either, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { COLOUR_IN_THE_DARK } from '../looks'
import { useNotice } from '../notice'
import { DrawingBench } from './DrawingPanel'

import type { Controls, ModSlot } from '../../core/controls'
import type { LabOption, LabReset } from '../../ui/LabDiagram'
import type { Cutter } from '../cutout'
import type { StoryProps } from '../story'

const LAB = 'https://myloveydove.com/videoskillet/lab'
const NEBULA = `${LAB}/cosmic-cliffs.jpg`

const CLIPS = [
  {
    label: 'ribbon',
    file: 'gymnast-green-screen',
    credit: {
      what: 'Ribbon gymnast from',
      title: 'Varvara Filiou (GRE) ribbon, 2016 Thiais trainings',
      href: 'https://commons.wikimedia.org/wiki/File:Varvara_FILIOU_(GRE)_ribbon_-_2016_Thiais_trainings.webm',
      by: 'thelegendofNeshka',
      licence: 'CC BY 3.0',
      licenceHref: 'https://creativecommons.org/licenses/by/3.0',
    },
  },
  {
    label: 'flamenco',
    file: 'flamenco-green-screen',
    credit: {
      what: 'Flamenco dancer from',
      title: 'Theatre Flamenco Work Sample',
      href: 'https://commons.wikimedia.org/wiki/File:Theatre_Flamenco_Work_Sample.webm',
      by: 'Theatre Flamenco of San Francisco',
      licence: 'CC BY 3.0',
      licenceHref: 'https://creativecommons.org/licenses/by/3.0',
    },
  },
  {
    label: 'ice dance',
    file: 'ice-dance-green-screen',
    credit: {
      what: 'Ice dancers from',
      title: 'Hannah Lim & Ye Quan 2025 Worlds Free Dance lift',
      href: 'https://commons.wikimedia.org/wiki/File:Hannah_Lim_%26_Ye_Quan_2025_Worlds_Free_Dance_lift.webm',
      by: 'FloweringDagwood',
      licence: 'CC BY 4.0',
      licenceHref: 'https://creativecommons.org/licenses/by/4.0',
    },
  },
  {
    label: 'dervish',
    file: 'dervish-green-screen',
    credit: {
      what: 'Whirling dervish from',
      title: 'Drehender Derwisch',
      href: 'https://commons.wikimedia.org/wiki/File:02018_0934_Drehender_Derwisch.webm',
      by: 'Silar',
      licence: 'CC BY-SA 4.0',
      licenceHref: 'https://creativecommons.org/licenses/by-sa/4.0',
    },
  },
] as const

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
  store: {
    bKeyFill: 2,
    bKeyFillFraming: 1,
    bKeyFillHueDeg: 30,
    bKeyFillMixA: 0,
    cfbHold: 3,
  },
}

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

const COLOUR_LOOP = {
  label: 'colour loop',
  patch: { ...MIXER_AT_REST, ...COLOUR_IN_THE_DARK.patch, bGain: 0.7 },
  mod: COLOUR_IN_THE_DARK.mod ?? [],
}

const PATCHES: readonly (LabOption & { mod: readonly ModSlot[] })[] = [
  { label: 'ghosts', patch: GHOSTS, mod: [] },
  { label: 'freeze', patch: FROZEN, mod: [] },
  COLOUR_LOOP,
  {
    label: 'slipping genlock',
    patch: {
      ...MIXER_AT_REST,
      ...FILLS.store,
      ...KEY_ON,
      bWanderUs: 6,
      bCaptureUs: 0.5,
      chromaGain: 1.5,
    },
    mod: [],
  },
  { label: 'clean', patch: MIXER_AT_REST, mod: [] },
]

const PATCH_IS = ['bKeyFill', 'cfbHold', 'cfbReturn'] as const

const START = {
  ...DEFAULT_CONTROLS,
  bKeyHueDeg: BACKING_HUE,
  bKeyAcceptDeg: 40,
  bKeySpill: 0.8,
  ...GHOSTS,
}

const INVERTED = 2

const KEYER: readonly LabOption[] = [
  { label: 'off', patch: { bKey: 0 } },
  { label: 'on', patch: KEY_ON },
  { label: 'inverted', patch: { bKey: -1 } },
]

const FRAME_STORE = 2
const FREEZE = 3
const STAMP_FRAMES = 3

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
    'Loading the person cutout, about 15 MB. Deck B shows the picture whole until it arrives.',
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
      <LabChoice
        name="Deck B"
        options={[...CLIPS.map(c => c.label), ...OWN]}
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

function Stamp({
  engine,
  patchBench,
}: {
  engine: StoryProps['engine']
  patchBench: (patch: Partial<Controls>) => void
}) {
  const pending = useRef(0)

  useEffect(() => () => cancelAnimationFrame(pending.current), [])

  const after = (frames: number, then: () => void) => {
    pending.current = requestAnimationFrame(() =>
      frames > 1 ? after(frames - 1, then) : then(),
    )
  }

  return (
    <div className={styles.row}>
      <button
        type="button"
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
      <button
        type="button"
        onClick={() => {
          cancelAnimationFrame(pending.current)
          if (stamping(engine.getControls())) patchBench({ bKeyFill: FREEZE })
          engine.retakeFreeze()
        }}
      >
        Clear
      </button>
    </div>
  )
}

export function ChromakeyPanel({
  engine,
  showPicture,
  showPortrait,
  onWhack,
}: StoryProps) {
  useBackdrop(NEBULA, showPicture, showPortrait)
  useJolt({ engine, onWhack }, colourLockSlipped, RELOCK_FRAMES)
  const camera = useCamera()
  const [clip, setClip] = useState<Clip>(CLIPS[0])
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
    engine.retakeFreeze()
  }, [engine, own, clip])
  useEffect(
    () => () => {
      if (file !== null) URL.revokeObjectURL(file)
    },
    [file],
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
      >
        <PatchBench>
          {patchBench => (
            <DeckB
              video={video}
              camera={camera}
              clip={clip}
              onClip={setClip}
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
          {patchBench => (
            <>
              <LabSwitch
                name="Keyer"
                options={KEYER}
                onPick={index => {
                  const { bKeyFill } = engine.getControls()
                  if (index === INVERTED && bKeyFill >= FRAME_STORE) {
                    patchBench(COLOUR_LOOP.patch)
                    engine.setModSlots([...COLOUR_LOOP.mod])
                  }
                  if (bKeyFill !== FREEZE) engine.retakeFreeze()
                }}
              />
              <LabSwitch
                name="Patch"
                options={PATCHES}
                by={PATCH_IS}
                onPick={index => {
                  engine.setModSlots([...PATCHES[index]!.mod])
                  if (PATCHES[index]!.patch !== FROZEN) engine.retakeFreeze()
                }}
              />
              <Stamp engine={engine} patchBench={patchBench} />
            </>
          )}
        </PatchBench>
      </DrawingBench>
      <p className={styles.credit}>
        {own === null && (
          <span>
            {clip.credit.what}{' '}
            <a href={clip.credit.href}>{clip.credit.title}</a> by{' '}
            {clip.credit.by},{' '}
            <a href={clip.credit.licenceHref}>{clip.credit.licence}</a>, cut out
            with a matting model and set against a lit green backing.
          </span>
        )}
        <span>
          Cosmic Cliffs in the Carina Nebula:{' '}
          <a href="https://science.nasa.gov/asset/webb/cosmic-cliffs-in-the-carina-nebula-nircam-image/">
            NASA, ESA, CSA and STScI
          </a>
        </span>
      </p>
    </>
  )
}
