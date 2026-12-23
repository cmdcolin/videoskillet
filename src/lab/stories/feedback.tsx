import { useEffect, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { clamp, clamp01 } from '../../core/math'
import { Button, ToggleButtonGroup } from '../../ui/LabDiagram'
import { Changed } from '../Changed'
import {
  dropParam,
  numberCodec,
  pointCodec,
  readParam,
  readParamAs,
  writeParam,
} from '../hashParams'
import { between, either, useJolt } from '../jolt'
import styles from '../lab.module.css'
import {
  STEADY_TAPE,
  TUBE_CAMERA,
  WEAK_SUPPLY,
  WORN_TAPE,
  wear,
  wobble,
} from '../looks'
import { holds, STORE_AT_REST, useReopened } from '../reopened'
import { ThrowButtons } from '../throws'
import { useHashState } from '../useHashState'
import { XYPad } from '../XYPad'

import type { Controls, ModSlot } from '../../core/controls'
import type { Look } from '../looks'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis } from '../XYPad'

interface Hit {
  name: string
  slot: ModSlot
}

const LINES = [-240, 240] as const

const SLAM_THE_GAIN: Hit = {
  name: 'Slam the gain',
  slot: wobble(5, 'cfbGain', 'trig', 1.5, 0.05, [-3, 3]),
}

const knockTheDelay = (id: number, rateHz: number, depth: number) => ({
  name: 'Knock the delay',
  slot: wobble(id, 'cfbLines', 'trig', rateHz, depth, LINES),
})

// The frame store's freeze button: the held frame fills the whole picture
// until it is let go.
const HIT_FREEZE: Throw = {
  name: 'Hit freeze',
  key: 'a',
  peak: { cfbMix: 1, cfbKeyLevel: 100 },
  frames: 30,
}

// The mixer loop's frame sync rewrites sync and burst, so only the picture goes
// round. With no delay on the return and colour framing on, every lap comes
// back in step with the live carrier and the hue stays where it was.
const IN_STEP = {
  cfbDelayUs: 0,
  cfbFraming: 1,
  cfbGenlock: 1,
} as const

// The camera loop shoots the receiver's own screen, so the set's colour and
// level are inside it and compound every lap. These lens settings keep the
// round trip under unity: the lens is soft, the sensor cuts dim trails to
// black and rolls highlights into a shoulder, and the vignette ends the trails
// before the border.
const LENS = {
  fbFocus: 0.3,
  fbBlack: 0.05,
  fbKnee: 0.6,
  fbVign: 0.4,
} as const

// Only the loop's colour goes round, just under unity, so it hangs in the air
// while the live brightness holds the subject. A delay of one and a half
// subcarrier cycles lands each lap back on the live hue.
const COLOUR_TRAILS: Look = {
  patch: {
    ...STEADY_TAPE,
    noiseIre: 1,
    hvSagUs: 11,
    cfbMix: 0.95,
    cfbGain: 1.04,
    cfbDelayUs: 0.419,
    cfbReturn: 1,
    cfbLines: -4,
    cfbGenlock: 1,
    chromaGain: 1.9,
    crtSat: 1.3,
  },
}

// The frame store grabs a frame and holds it, and each grab lands further down,
// so the subject leaves a ladder of still copies. The tape sticks to its drum
// and jumps, so every copy is torn in a different place.
const FROZEN_GHOSTS: Look = {
  patch: {
    ...WORN_TAPE,
    ...WEAK_SUPPLY,
    ...IN_STEP,
    noiseIre: 1,
    chromaNoiseIre: 2,
    underJitterDeg: 1.5,
    dropoutRate: 6,
    tbStickNs: 1800,
    hvSagUs: 8,
    cfbMix: 0.8,
    cfbGain: 1,
    cfbHold: 14,
    cfbLines: 14,
    chromaGain: 1.7,
  },
}

// A pickup tube on the camera loop: highlights charge its target past what one
// field reads, so a moving light drains over several fields. The camera sits low
// and to one side, so each lap carries the tails up and across.
const COMET_TAILS: Look = {
  patch: {
    ...WORN_TAPE,
    ...WEAK_SUPPLY,
    ...TUBE_CAMERA,
    ...LENS,
    crtSat: 1.15,
    hvSagUs: 5,
    fbMix: 0.74,
    fbGain: 1.15,
    fbZoom: 1,
    fbShiftX: -0.01,
    fbShiftY: 0.01,
    fbComet: 0.8,
    chromaGain: 1.05,
  },
}

// The camera on the loop is tilted a degree and framed wide, so every echo turns
// and grows past the one before. Its orthicon rings the echoes with dark, which
// splits them into streaks that burn away from the subject.
const TURNING_PICTURE: Look = {
  patch: {
    ...WORN_TAPE,
    ...WEAK_SUPPLY,
    ...TUBE_CAMERA,
    ...LENS,
    crtSat: 1.15,
    hvSagUs: 5,
    fbMix: 0.74,
    fbGain: 1.15,
    fbZoom: 1.02,
    fbRotateDeg: 1.2,
    fbShiftX: -0.01,
    fbHalo: 0.6,
    chromaGain: 1.2,
  },
}

// The frame store's peak hold keeps the bright parts of the picture, and each lap
// lifts them four lines, so highlights smear upward and each dropout climbs in a
// ladder. Colour changes sign from line to line, so a lift by an odd number of
// lines would cancel it.
const SMEARED_HIGHLIGHTS: Look = {
  patch: {
    ...WEAK_SUPPLY,
    ...IN_STEP,
    noiseIre: 2,
    headSwitchNoise: 0.8,
    dropoutRate: 8,
    dropoutLenUs: 9,
    hvSagUs: 11,
    cfbMix: 0.85,
    cfbGain: 1,
    cfbTrail: 0.92,
    cfbLines: -4,
    chromaGain: 1.6,
    crtSat: 1.3,
  },
}

// The camera's luma tube is an image orthicon, which rings each highlight with
// dark. Every lap rings the rings, so stripes grow out of the picture's own
// outlines. The bright ones pull the set's weak supply down, so each stripe
// drags its lines sideways and the next lap drags them again.
const LIVING_ZEBRA: Look = {
  patch: {
    ...WORN_TAPE,
    ...WEAK_SUPPLY,
    ...TUBE_CAMERA,
    hvSagUs: 7,
    fbMix: 0.5,
    fbGain: 1.2,
    fbZoom: 1.004,
    fbShiftX: 0.012,
    fbFocus: 3,
    fbBlack: 0.04,
    fbKnee: 1,
    fbVign: 0.2,
    fbHalo: 1.3,
    fbHaloPx: 18,
    chromaGain: 1.5,
    crtSat: 1.3,
  },
}

const PATCHES: readonly {
  slug: string
  name: string
  look: Look
  x: PadAxis
  y: PadAxis
  hits: readonly Hit[]
  throws?: readonly Throw[]
}[] = [
  // The page opens on this one, so it has to fill in fast. It is at full
  // brightness a quarter of a second after a clip arrives, where the frozen
  // ghosts take two seconds to climb out of a store that starts black.
  {
    slug: 'zebra',
    name: 'living zebra',
    look: LIVING_ZEBRA,
    x: {
      key: 'fbHaloPx',
      low: 'fine stripes',
      high: 'broad stripes',
      min: 9,
      max: 30,
      step: 0.5,
    },
    y: {
      key: 'fbHalo',
      low: 'faint stripes',
      high: 'hard stripes',
      min: 0.8,
      max: 3,
      step: 0.05,
    },
    hits: [
      {
        name: 'Jerk the zoom',
        slot: wobble(14, 'fbZoom', 'trig', 1.5, 0.5, [1, 1.12]),
      },
    ],
  },
  {
    slug: 'held',
    name: 'frozen ghosts',
    look: FROZEN_GHOSTS,
    x: {
      key: 'cfbHold',
      low: 'short hold',
      high: 'long hold',
      min: 3,
      max: 60,
      step: 1,
    },
    y: {
      key: 'cfbGain',
      low: 'ghosts fade',
      high: 'ghosts linger',
      min: 0.8,
      max: 1,
      step: 0.01,
    },
    hits: [knockTheDelay(1, 1, 0.12)],
    throws: [HIT_FREEZE],
  },
  {
    slug: 'comets',
    name: 'comet tails',
    look: COMET_TAILS,
    x: {
      key: 'fbShiftX',
      low: 'stream left',
      high: 'stream right',
      min: 0.01,
      max: -0.01,
      step: 0.001,
    },
    y: {
      key: 'fbShiftY',
      low: 'stream down',
      high: 'stream up',
      min: -0.01,
      max: 0.01,
      step: 0.001,
    },
    hits: [
      {
        name: 'Flare the tube',
        slot: wobble(10, 'fbGain', 'trig', 1.2, 0.4, [1.1, 1.5]),
      },
    ],
  },
  {
    slug: 'colour',
    name: 'colour trails',
    look: COLOUR_TRAILS,
    x: {
      key: 'cfbLines',
      low: 'drifts up',
      high: 'drifts down',
      min: -6,
      max: 6,
      step: 2,
    },
    y: {
      key: 'cfbGain',
      low: 'short trails',
      high: 'long trails',
      min: 0.85,
      max: 1.3,
      step: 0.01,
    },
    hits: [SLAM_THE_GAIN],
  },
  {
    slug: 'drift',
    name: 'turning picture',
    look: TURNING_PICTURE,
    x: {
      key: 'fbRotateDeg',
      low: 'turns left',
      high: 'turns right',
      min: -2,
      max: 2,
      step: 0.01,
    },
    y: {
      key: 'fbZoom',
      low: 'draws in',
      high: 'spreads out',
      min: 0.98,
      max: 1.03,
      step: 0.001,
    },
    hits: [
      {
        name: 'Bump the camera',
        slot: wobble(12, 'fbShiftX', 'ring', 2, 0.02, [-0.05, 0.05]),
      },
    ],
  },
  {
    slug: 'smear',
    name: 'smeared highlights',
    look: SMEARED_HIGHLIGHTS,
    x: {
      key: 'cfbTrail',
      low: 'short smear',
      high: 'long smear',
      min: 0.7,
      max: 0.97,
      step: 0.01,
    },
    y: {
      key: 'cfbLines',
      low: 'smears fall',
      high: 'smears rise',
      min: 6,
      max: -6,
      step: 2,
    },
    hits: [knockTheDelay(13, 2, 0.03)],
  },
]

export const LOOP_SLUGS = PATCHES.map(p => p.slug)
export const LOOP_NAMES = PATCHES.map(p => p.name)

const loopFromHash = () => {
  const found = PATCHES.findIndex(p => p.slug === readParam('loop'))
  return found < 0 ? 0 : found
}

const spanCodec = ({ min, max }: PadAxis) =>
  numberCodec(Math.min(min, max), Math.max(min, max))

const padCodec = ({ x, y }: (typeof PATCHES)[number]) =>
  pointCodec(spanCodec(x), spanCodec(y))

const fed = ({ patch }: Look, amount: number) => ({
  cfbMix: (patch.cfbMix ?? 0) * amount,
  fbMix: (patch.fbMix ?? 0) * amount,
})

const rest = ({ look, x, y }: (typeof PATCHES)[number]) => ({
  x: look.patch[x.key] ?? DEFAULT_CONTROLS[x.key],
  y: look.patch[y.key] ?? DEFAULT_CONTROLS[y.key],
})

const onAxis = (board: Controls, { key, min, max }: PadAxis) =>
  clamp(board[key], Math.min(min, max), Math.max(min, max))

// How far up the fader is, read off whichever loop the preset runs.
const fedOn = (board: Controls, { patch }: Look) => {
  const key = patch.cfbMix ? 'cfbMix' : 'fbMix'
  return clamp01(board[key] / (patch[key] ?? 1))
}

const kept = (board: Controls, { look, x, y }: (typeof PATCHES)[number]) =>
  holds(board, look.patch, [x.key, y.key, 'cfbMix', 'fbMix'])

const withHits = ({ look, hits }: (typeof PATCHES)[number]) => ({
  patch: look.patch,
  mod: [...(look.mod ?? []), ...hits.map(hit => hit.slot)],
})

const loopKnockedOpen = ({ fbRotateDeg }: Controls) => ({
  cfbMix: 0,
  fbShiftX: either() * between(0.005, 0.015),
  fbShiftY: between(0.004, 0.01),
  fbRotateDeg: fbRotateDeg + either() * between(0.5, 1),
})

const colourSurge = () => ({
  cfbGain: 1.45,
  cfbLines: either() * between(3, 6),
})

export function FeedbackPanel({ engine, onWhack }: StoryProps) {
  const [chosen, setChosen] = useState(loopFromHash)
  const patch = PATCHES[chosen]!
  const home = rest(patch)
  const [amount, setAmount] = useHashState('fader', numberCodec(0, 1), 1, () =>
    fedOn(engine.getControls(), patch.look),
  )
  const [at, setAt] = useHashState('pad', padCodec(patch), home, () => ({
    x: onAxis(engine.getControls(), patch.x),
    y: onAxis(engine.getControls(), patch.y),
  }))
  const reopened = useReopened()
  // The fader reads the board, so a loop that has moved off the setting the
  // reader left shows in the address before the fader writes over it.
  const [lost, setLost] = useState(() => {
    if (!reopened) return false
    const left = readParamAs('fader', numberCodec(0, 1), 1)
    const board = engine.getControls()
    return (
      !kept(board, patch) || Math.abs(fedOn(board, patch.look) - left) > 0.01
    )
  })
  // Counts the picks, so picking the preset already chosen puts it on again.
  const [take, setTake] = useState(0)
  const pick = (index: number) => {
    writeParam('loop', PATCHES[index]!.slug)
    dropParam('pad')
    setChosen(index)
    setAt(rest(PATCHES[index]!))
    if (lost) {
      setAmount(1)
      engine.applyControls(STORE_AT_REST)
    }
    setLost(false)
    setTake(n => n + 1)
  }
  useJolt(
    { engine, onWhack },
    patch.slug === 'colour' ? colourSurge : loopKnockedOpen,
  )

  useEffect(() => {
    wear(engine, withHits(patch))
    // oxlint-disable-next-line react/exhaustive-deps
  }, [patch, take])

  useEffect(() => {
    engine.applyControls({
      ...fed(patch.look, amount),
      [patch.x.key]: at.x,
      [patch.y.key]: at.y,
    })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [patch, amount, at, take])

  return (
    <div className={styles.booth}>
      <ToggleButtonGroup
        label="Loop"
        options={PATCHES.map(p => p.name)}
        value={lost ? -1 : chosen}
        onChange={pick}
      />
      {lost ? <Changed onPutBack={() => pick(chosen)} /> : null}
      <XYPad
        label={`${patch.name} loop`}
        x={patch.x}
        y={patch.y}
        at={at}
        home={home}
        onMove={setAt}
      />
      <div className={styles.row} role="group" aria-label="Hit the loop">
        {patch.hits.map(hit => (
          <Button
            key={hit.name}
            type="button"
            onClick={() => engine.fireMod(hit.slot.id)}
          >
            {hit.name}
          </Button>
        ))}
        <ThrowButtons engine={engine} throws={patch.throws ?? []} />
      </div>
      <label className={styles.fader}>
        Feedback
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={amount}
          onChange={e => setAmount(Number(e.currentTarget.value))}
        />
      </label>
    </div>
  )
}
