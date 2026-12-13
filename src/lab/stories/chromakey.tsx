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
import { useNotice } from '../notice'
import { XYPad } from '../XYPad'
import { DrawingBench } from './DrawingPanel'

import type { Controls } from '../../core/controls'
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

const RAINBOW = {
  bKeyFill: 2,
  cfbHold: 3,
  bKeyFillHueDeg: 30,
  bKeyFillMixA: 0,
  bKeyFillFraming: 1,
}

const KEYED_SSAVI = 6

const SCRAMBLED = {
  scramble: 0.5,
  scrambleMode: KEYED_SSAVI,
  hDetuneHz: 6,
  hHold: 0.3,
  killThresh: 1,
  chromaGain: 1.4,
  crtSat: 1.3,
}

const IN_THE_CLEAR = {
  scramble: DEFAULT_CONTROLS.scramble,
  scrambleMode: DEFAULT_CONTROLS.scrambleMode,
  hDetuneHz: DEFAULT_CONTROLS.hDetuneHz,
  hHold: DEFAULT_CONTROLS.hHold,
  killThresh: DEFAULT_CONTROLS.killThresh,
  chromaGain: DEFAULT_CONTROLS.chromaGain,
  crtSat: DEFAULT_CONTROLS.crtSat,
}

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
  ...RAINBOW,
  ...SCRAMBLED,
}

const KEYER: readonly LabOption[] = [
  { label: 'off', patch: { bKey: 0 } },
  { label: 'hue slice', patch: { bKey: 1, bKeyAdditive: 0 } },
  { label: 'inverted', patch: { bKey: -1, bKeyAdditive: 0 } },
  { label: 'additive', patch: { bKey: 1, bKeyAdditive: 1 } },
]

const STORE_AT_REST = {
  cfbHold: DEFAULT_CONTROLS.cfbHold,
  bKeyFillHueDeg: 0,
  bKeyFillMixA: 0,
  bKeyFillFraming: 0,
}

const FILL: readonly LabOption[] = [
  { label: 'backdrop', patch: { bKeyFill: 0, ...STORE_AT_REST } },
  {
    label: 'matte',
    patch: {
      bKeyFill: 1,
      bKeyMatteY: 0.3,
      bKeyMatteHueDeg: 20,
      bKeyMatteSat: 0.4,
      ...STORE_AT_REST,
    },
  },
  { label: 'frame store', patch: RAINBOW },
  {
    label: 'freeze',
    patch: { bKeyFill: 3, ...STORE_AT_REST, bKeyFillFraming: 1 },
  },
]

const FILL_IS = ['bKeyFill'] as const
const FRAME_STORE = 2

const RECORDS: PadAxis = {
  key: 'cfbHold',
  low: 'records often',
  high: 'records seldom',
  min: 3,
  max: 29,
  step: 2,
}

const TURNS: PadAxis = {
  key: 'bKeyFillHueDeg',
  low: 'plain copies',
  high: 'rainbow copies',
  min: 0,
  max: 60,
  step: 1,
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

const CHANNEL: readonly LabOption[] = [
  { label: 'in the clear', patch: IN_THE_CLEAR },
  { label: 'scrambled', patch: SCRAMBLED },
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
      >
        <PatchBench>
          {patchBench => (
            <DeckB video={video} camera={camera} patchBench={patchBench} />
          )}
        </PatchBench>
        <ChromaKeyBends />
        <LabSwitch name="Keyer" options={KEYER} />
        <LabSwitch
          name="Fill"
          options={FILL}
          by={FILL_IS}
          onPick={index => {
            if (FILL[index]!.patch.bKeyFill === FRAME_STORE)
              engine.retakeFreeze()
          }}
        />
        <PatchBench>
          {(patchBench, board) =>
            board.bKeyFill === FRAME_STORE && (
              <XYPad
                label="Frame store"
                x={RECORDS}
                y={TURNS}
                at={{ x: board.cfbHold, y: board.bKeyFillHueDeg }}
                onMove={at =>
                  patchBench({ cfbHold: at.x, bKeyFillHueDeg: at.y })
                }
              />
            )
          }
        </PatchBench>
        <LabSwitch name="Edge" options={EDGE} />
        <LabSwitch name="Key path" options={KEY_PATH} />
        <LabSwitch
          name="Channel"
          options={CHANNEL}
          onPick={() => engine.retakeFreeze()}
        />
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
