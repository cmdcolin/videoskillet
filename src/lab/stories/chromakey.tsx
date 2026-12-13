import { useEffect, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import {
  ChromaKeyBends,
  LabChoice,
  LabSwitch,
  PatchBench,
} from '../../ui/LabDiagram'
import { backingOf } from '../backing'
import { SUFFIX, useBackdrop, useForeground } from '../broadcast'
import { between, either, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { COLOUR_IN_THE_DARK, wobble } from '../looks'
import { useNotice } from '../notice'
import { XYPad } from '../XYPad'
import { DrawingBench } from './DrawingPanel'

import type { Controls, ModSlot } from '../../core/controls'
import type { LabOption, LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'
import type { PadAxis } from '../XYPad'

const LAB = 'https://myloveydove.com/videoskillet/lab'
const NEBULA = `${LAB}/cosmic-cliffs.jpg`
const GREEN_SCREEN = `${LAB}/dervish-green-screen${SUFFIX}`

const BACKING_HUE = 252
const CAMERA_WEDGE = 25
const SAMPLE = { width: 96, height: 72 }
const SAMPLE_RETRY_MS = 300
const NEARLY_GREY = 0.03

const CAMERA_FAILED =
  'The camera did not open. Allow this page to use a camera and pick Your camera again.'
const NEEDS_SECURE = 'This page needs a secure connection to use a camera.'

const SUBCARRIER_CYCLE_US = 1 / 3.579545

const FILLS = {
  backdrop: {
    bKeyFill: 0,
    bKeyFillFraming: 0,
    bKeyFillHueDeg: 0,
    bKeyFillMixA: 0,
    cfbHold: 0,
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
  chromaGain: DEFAULT_CONTROLS.chromaGain,
  crtSat: DEFAULT_CONTROLS.crtSat,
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
  ...FILLS.backdrop,
}

const ECHOES = {
  cfbMix: 0.97,
  cfbGain: 1,
  cfbKey: 0.8,
  cfbKeyLevel: 62,
  cfbKeySoft: 4,
  cfbGenlock: 1,
  cfbFraming: 1,
  cfbLines: -6,
  cfbDelayUs: 8 * SUBCARRIER_CYCLE_US,
  chromaGain: 1.4,
  crtSat: 1.2,
}

const CARRIER_WANDERS = wobble(
  3,
  'cfbCarrierKHz',
  'lorenz',
  0.2,
  0.04,
  [-200, 200],
)

const UNLOCKED = {
  bGenlock: 0,
  bGain: 0.6,
  aGain: 0.7,
  bDetuneHz: 8,
  bLineHz: 0.4,
  chromaGain: 1.5,
}

const MIXER: readonly (LabOption & { mod: readonly ModSlot[] })[] = [
  { label: 'clean', patch: MIXER_AT_REST, mod: [] },
  {
    label: 'colour loop',
    patch: { ...MIXER_AT_REST, ...COLOUR_IN_THE_DARK.patch, bGain: 0.7 },
    mod: COLOUR_IN_THE_DARK.mod ?? [],
  },
  {
    label: 'ring echoes',
    patch: {
      ...MIXER_AT_REST,
      ...UNLOCKED,
      ...ECHOES,
      cfbRing: 1,
      cfbRingSrc: 1,
      cfbCarrierKHz: 6,
    },
    mod: [CARRIER_WANDERS],
  },
  {
    label: 'slipping genlock',
    patch: {
      ...MIXER_AT_REST,
      ...FILLS.store,
      bWanderUs: 6,
      bCaptureUs: 0.5,
      chromaGain: 1.5,
      crtSat: 1.2,
    },
    mod: [],
  },
  { label: 'unlocked deck', patch: { ...MIXER_AT_REST, ...UNLOCKED }, mod: [] },
]

const OPENS_ON = MIXER[1]!

const MIXER_IS = [
  'cfbMix',
  'cfbReturn',
  'cfbRing',
  'fbMix',
  'bGenlock',
] as const

const START = {
  ...DEFAULT_CONTROLS,
  bGain: 1,
  bGenlock: 1,
  bKey: 1,
  bKeyHueDeg: BACKING_HUE,
  bKeyAcceptDeg: 40,
  bKeySpill: 0.8,
  bKeyLevel: 0.27,
  bKeyBackY: 0.4,
  ...OPENS_ON.patch,
}

const KEYER: readonly LabOption[] = [
  { label: 'off', patch: { bKey: 0 } },
  { label: 'hue slice', patch: { bKey: 1, bKeyAdditive: 0 } },
  { label: 'inverted', patch: { bKey: -1, bKeyAdditive: 0 } },
  { label: 'additive', patch: { bKey: 1, bKeyAdditive: 1 } },
]

const FILL: readonly LabOption[] = [
  { label: 'backdrop', patch: FILLS.backdrop },
  {
    label: 'matte',
    patch: {
      ...FILLS.backdrop,
      bKeyFill: 1,
      bKeyMatteY: 0.3,
      bKeyMatteHueDeg: 20,
      bKeyMatteSat: 0.4,
    },
  },
  { label: 'frame store', patch: FILLS.store },
  {
    label: 'freeze',
    patch: { ...FILLS.backdrop, bKeyFill: 3, bKeyFillFraming: 1 },
  },
]

const FILL_IS = ['bKeyFill'] as const
const FRAME_STORE = 2

const SIDEWAYS: PadAxis = {
  key: 'cfbDelayUs',
  low: 'echoes stay',
  high: 'echoes drift right',
  min: 0,
  max: 16 * SUBCARRIER_CYCLE_US,
  step: SUBCARRIER_CYCLE_US,
}

const UPWARDS: PadAxis = {
  key: 'cfbLines',
  low: 'echoes fall',
  high: 'echoes rise',
  min: 24,
  max: -24,
  step: 2,
}

const EDGE: readonly LabOption[] = [
  { label: 'none', patch: { bKeyEdge: 0 } },
  {
    label: 'border',
    patch: {
      bKeyEdge: 1,
      bKeyEdgeUs: 0.3,
      bKeyEdgeY: 0.8,
      bKeyEdgeHueDeg: 167,
      bKeyEdgeSat: 0.35,
    },
  },
  {
    label: 'drop shadow',
    patch: { bKeyEdge: 2, bKeyEdgeUs: 1.2, bKeyEdgeY: 0, bKeyEdgeSat: 0 },
  },
  {
    label: 'extrude',
    patch: {
      bKeyEdge: 3,
      bKeyEdgeUs: 2.5,
      bKeyEdgeY: 0.45,
      bKeyEdgeHueDeg: 104,
      bKeyEdgeSat: 0.4,
    },
  },
]

const KEY_PATH: readonly LabOption[] = [
  { label: 'trimmed', patch: { bKeyDelayUs: 0 } },
  { label: 'late', patch: { bKeyDelayUs: 0.8 } },
]

const RESETS: readonly LabReset[] = [
  { label: 'wheel', keys: ['bKeyHueDeg', 'bKeyAcceptDeg'] },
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

const sampled = (video: HTMLVideoElement) => {
  const canvas = new OffscreenCanvas(SAMPLE.width, SAMPLE.height)
  const g = canvas.getContext('2d', { willReadFrequently: true })
  if (g === null) return null
  g.drawImage(video, 0, 0, SAMPLE.width, SAMPLE.height)
  const { data } = g.getImageData(0, 0, SAMPLE.width, SAMPLE.height)
  return backingOf(data, SAMPLE.width, SAMPLE.height)
}

const reading = ({ hueDeg, saturation }: Backing) =>
  `The keyer took its backing from the edges of your picture: hue ${hueDeg}°, saturation ${saturation.toFixed(2)}.${saturation < NEARLY_GREY ? ' That is nearly grey, so the camera’s noise flickers in and out of the key.' : ''}`

// Deck B's picture, and the keyer's setup to go with it. The camera gets the
// colour round the edges of its first frames as the backing, the way a
// keyer's auto setup samples a backing, and the dervish gets his green back.
function DeckB({
  video,
  camera,
  patchBench,
}: {
  video: HTMLVideoElement
  camera: ReturnType<typeof useCamera>
  patchBench: (patch: Partial<Controls>) => void
}) {
  const [backing, setBacking] = useState<Backing | null>(null)
  const live = camera.stream !== null

  useEffect(() => {
    let timer = 0
    const sample = () => {
      const found = video.videoWidth > 0 ? sampled(video) : null
      if (found === null) timer = window.setTimeout(sample, SAMPLE_RETRY_MS)
      else {
        patchBench({
          bKeyHueDeg: found.hueDeg,
          bKeyClip: found.clip,
          bKeyAcceptDeg: CAMERA_WEDGE,
        })
        setBacking(found)
      }
    }
    if (live) timer = window.setTimeout(sample, SAMPLE_RETRY_MS)
    return () => clearTimeout(timer)
    // oxlint-disable-next-line react/exhaustive-deps
  }, [camera.stream])

  return (
    <>
      <LabChoice
        name="Deck B"
        options={['dervish', 'your camera']}
        pressed={index => (index === 1) === live}
        onPick={index => {
          if (index === 1) camera.open()
          else {
            camera.close()
            setBacking(null)
            patchBench({
              bKeyHueDeg: START.bKeyHueDeg,
              bKeyClip: START.bKeyClip,
              bKeyAcceptDeg: START.bKeyAcceptDeg,
            })
          }
        }}
      />
      {live && backing !== null && (
        <p className={styles.padReading}>{reading(backing)}</p>
      )}
    </>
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
  const video = useForeground(engine, camera.stream ?? GREEN_SCREEN)
  return (
    <>
      <DrawingBench
        engine={engine}
        name="chromakey"
        start={START}
        resets={RESETS}
        mod={OPENS_ON.mod}
      >
        <PatchBench>
          {patchBench => (
            <DeckB video={video} camera={camera} patchBench={patchBench} />
          )}
        </PatchBench>
        <ChromaKeyBends />
        <LabSwitch name="Keyer" options={KEYER} />
        <LabSwitch
          name="Mixer"
          options={MIXER}
          by={MIXER_IS}
          onPick={index => {
            engine.setModSlots([...MIXER[index]!.mod])
            engine.retakeFreeze()
          }}
        />
        <PatchBench>
          {(patchBench, board) =>
            board.cfbMix > 0 &&
            board.cfbKey > 0 && (
              <XYPad
                label="Echoes"
                x={SIDEWAYS}
                y={UPWARDS}
                at={{ x: board.cfbDelayUs, y: board.cfbLines }}
                onMove={at => patchBench({ cfbDelayUs: at.x, cfbLines: at.y })}
              />
            )
          }
        </PatchBench>
        <LabSwitch
          name="Fill"
          options={FILL}
          by={FILL_IS}
          onPick={index => {
            if (FILL[index]!.patch.bKeyFill === FRAME_STORE)
              engine.retakeFreeze()
          }}
        />
        <LabSwitch name="Edge" options={EDGE} />
        <LabSwitch name="Key path" options={KEY_PATH} />
      </DrawingBench>
      <p className={styles.credit}>
        <span>
          Whirling dervish from{' '}
          <a href="https://commons.wikimedia.org/wiki/File:02018_0934_Drehender_Derwisch.webm">
            Drehender Derwisch
          </a>{' '}
          by Silar,{' '}
          <a href="https://creativecommons.org/licenses/by-sa/4.0">
            CC BY-SA 4.0
          </a>
          , cut out with a matting model and set against a lit green backing.
        </span>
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
