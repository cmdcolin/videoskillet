import { useEffect, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { clamp } from '../../core/math'
import { Button, ToggleButtonGroup } from '../../ui/LabDiagram'
import { Changed } from '../Changed'
import { flagCodec, slugCodec } from '../hashParams'
import { between, either, useJolt } from '../jolt'
import styles from '../lab.module.css'
import { wear, wobble } from '../looks'
import { CyclePresets } from '../LoopButton'
import { Range } from '../Range'
import { holds, STORE_AT_REST, useReopened } from '../reopened'
import { ThrowButtons } from '../throws'
import { useHashState } from '../useHashState'
import { usePresetCycle } from '../usePresetCycle'
import { MoreButton, Pads, XYPad } from '../XYPad'

import type { ControlKey, Controls } from '../../core/controls'
import type { Codec } from '../hashParams'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis } from '../XYPad'

interface Joystick {
  title: string
  // Whether the page opens with it. The others come up with More joysticks.
  front?: boolean
  x: PadAxis
  y: PadAxis
}

interface Loop {
  name: string
  // The fader's control, its top, and where touching one of the loop's
  // joysticks brings it when it is down.
  fader: ControlKey
  max: number
  up: number
  joysticks: readonly Joystick[]
}

// The mixer's program output patched back into one of its own inputs. The
// return comes back upside down and only where the keyer lets it through, so
// each lap cuts a hole beside the last one and the picture leaves torn copies
// of itself in stripes.
const MIXER: Loop = {
  name: 'Mixer loop',
  fader: 'cfbMix',
  max: 0.95,
  up: 0.92,
  joysticks: [
    {
      title: 'Echo',
      front: true,
      x: {
        key: 'cfbDelayUs',
        low: 'tight',
        high: 'wide',
        min: 0.1,
        max: 6,
        step: 0.01,
      },
      y: {
        key: 'cfbLines',
        low: 'falls',
        high: 'climbs',
        min: 40,
        max: -40,
        step: 1,
      },
    },
    {
      title: 'Bite',
      x: {
        key: 'cfbKeyLevel',
        low: 'highlights',
        high: 'everything',
        min: 50,
        max: 10,
        step: 0.5,
      },
      y: {
        key: 'cfbClockPct',
        low: 'squeezes',
        high: 'fans out',
        min: -2,
        max: 2,
        step: 0.02,
      },
    },
    {
      // A resonant circuit across the loop. Low, it rings in ripples, and near
      // the colour subcarrier the set decodes the ringing as colour.
      title: 'Howl',
      front: true,
      x: {
        key: 'cfbFilterMHz',
        low: 'ripples',
        high: 'rainbow',
        min: 0.5,
        max: 4,
        step: 0.02,
      },
      y: {
        key: 'cfbFilterBoost',
        low: 'quiet',
        high: 'screams',
        min: 0,
        max: 5,
        step: 0.05,
      },
    },
  ],
}

// A tube camera filming the set. Its orthicon rings each highlight with dark
// and every lap rings the rings, so stripes grow out of the picture's outlines
// and travel wherever the camera is aimed.
const CAMERA: Loop = {
  name: 'Camera loop',
  fader: 'fbMix',
  max: 0.85,
  up: 0.66,
  joysticks: [
    {
      title: 'Aim',
      x: {
        key: 'fbShiftX',
        low: 'left',
        high: 'right',
        min: 0.08,
        max: -0.08,
        step: 0.001,
      },
      y: {
        key: 'fbShiftY',
        low: 'down',
        high: 'up',
        min: -0.08,
        max: 0.08,
        step: 0.001,
      },
    },
    {
      title: 'Spin and zoom',
      front: true,
      x: {
        key: 'fbRotateDeg',
        low: 'spins left',
        high: 'spins right',
        min: -12,
        max: 12,
        step: 0.1,
      },
      y: {
        key: 'fbZoom',
        low: 'falls in',
        high: 'bursts out',
        min: 0.9,
        max: 1.12,
        step: 0.002,
      },
    },
    {
      title: 'Stripes',
      x: {
        key: 'fbHaloPx',
        low: 'fine',
        high: 'fat',
        min: 12,
        max: 40,
        step: 0.5,
      },
      y: {
        key: 'fbHalo',
        low: 'soft',
        high: 'hard',
        min: 1.5,
        max: 3.5,
        step: 0.05,
      },
    },
  ],
}

const LOOPS = [MIXER, CAMERA]

// Both loops as they are wired, on a tape with dropouts and a set whose supply
// sags under bright picture. The frame sync on the mixer's return writes fresh
// sync, so the picture survives however far a joystick throws it. The store
// starts from rest, because one another experiment left holding would send
// still frames round.
const DESK = {
  ...STORE_AT_REST,
  noiseIre: 3,
  dropoutRate: 7,
  dropoutLenUs: 9,
  hvSagUs: 6,
  hvRing: 0.6,
  abl: 0.6,
  killThresh: 0,
  chromaGain: 1.6,
  crtSat: 1.3,
  cfbMix: 0.92,
  cfbGain: -1.05,
  cfbKey: 0.8,
  cfbKeyLevel: 36,
  cfbKeySoft: 8,
  cfbGenlock: 1,
  cfbDelayUs: 1.5,
  cfbLines: 9,
  cfbFilterMHz: 1.2,
  cfbFilterQ: 0.75,
  cfbFilterBoost: 0.5,
  fbMix: 0.66,
  fbGain: 1.3,
  fbZoom: 1.01,
  fbRotateDeg: 2,
  fbFocus: 0.3,
  fbBlack: 0.05,
  fbKnee: 0.6,
  fbVign: 0.4,
  fbHalo: 1.6,
  fbHaloPx: 18,
  fbLag: 0.5,
  fbComet: 0.5,
  crtBloom: 0.5,
  crtHalation: 0.4,
  scanBloom: 0.4,
} satisfies Partial<Controls>

// A preset sets where every joystick and fader stands. The joysticks keep the
// same jobs under all of them.
const PRESETS: readonly {
  slug: string
  name: string
  patch: Partial<Controls>
}[] = [
  { slug: 'both', name: 'both loops', patch: {} },
  { slug: 'echoes', name: 'torn echoes', patch: { fbMix: 0 } },
  { slug: 'zebra', name: 'living zebra', patch: { cfbMix: 0 } },
  {
    slug: 'howl',
    name: 'howlround',
    patch: { fbMix: 0, cfbFilterBoost: 2.5 },
  },
  {
    slug: 'burn',
    name: 'rainbow burn',
    patch: { cfbFilterMHz: 3.6, cfbFilterBoost: 2.6 },
  },
  {
    // Only the colour goes round, over the live brightness.
    slug: 'colour',
    name: 'acid colour',
    patch: {
      fbMix: 0,
      cfbReturn: 1,
      cfbGain: 1.5,
      cfbKeyLevel: 10,
      cfbDelayUs: 1.2,
      cfbLines: 2,
    },
  },
]

export const LOOP_SLUGS = PRESETS.map(p => p.slug)
export const LOOP_NAMES = PRESETS.map(p => p.name)

const THROWS: readonly Throw[] = [
  {
    name: 'Howl',
    key: 'a',
    peak: { cfbMix: 0.92, cfbFilterMHz: 1.2, cfbFilterBoost: 5 },
    frames: 8,
  },
  {
    name: 'Burn',
    key: 's',
    peak: { cfbMix: 0.92, cfbFilterMHz: 3.6, cfbFilterBoost: 5 },
    frames: 8,
  },
  {
    name: 'Spin',
    key: 'd',
    peak: { fbMix: 0.74, fbGain: 1.6, fbRotateDeg: 16, fbZoom: 0.92 },
    frames: 10,
  },
  {
    name: 'Crash zoom',
    key: 'g',
    peak: { fbMix: 0.74, fbGain: 1.6, fbZoom: 1.25, fbRotateDeg: -3 },
    frames: 10,
  },
  {
    name: 'Shove',
    key: 'h',
    peak: { fbMix: 0.74, fbGain: 1.6, fbShiftX: 0.12, cfbDelayUs: 6 },
    frames: 10,
  },
  {
    name: 'Shred',
    key: 'j',
    peak: { cfbMix: 0.92, cfbGenlock: 0, cfbKeyLevel: 10 },
    frames: 8,
  },
]

// While a sound plays, each kick punches the camera in and sets the mixer
// loop ringing.
const KICKED = [
  wobble(1, 'fbZoom', 'hit', 1, 0.03, [0.85, 1.3]),
  wobble(2, 'cfbFilterBoost', 'hit', 1, 0.16, [0, 8]),
]

interface Span {
  key: ControlKey
  lo: number
  hi: number
}

// Everything on the panel a hand can move, besides the held buttons.
const KNOBS: readonly Span[] = LOOPS.flatMap(({ fader, max, joysticks }) => [
  { key: fader, lo: 0, hi: max },
  ...joysticks
    .flatMap(({ x, y }) => [x, y])
    .map(({ key, min, max: end }) => ({
      key,
      lo: Math.min(min, end),
      hi: Math.max(min, end),
    })),
])
const KNOB_KEYS = KNOBS.map(k => k.key)

type Knobs = Readonly<Partial<Record<ControlKey, number>>>

const knobsOn = (board: Partial<Controls>): Knobs =>
  Object.fromEntries(
    KNOBS.map(({ key, lo, hi }) => [
      key,
      clamp(board[key] ?? DEFAULT_CONTROLS[key], lo, hi),
    ]),
  )

const patchOf = (preset: number): Partial<Controls> => ({
  ...DESK,
  ...PRESETS[preset]!.patch,
})

// The knobs in the address, as the ones that stand away from the preset's own
// places.
const knobsCodec = (home: Knobs): Codec<Knobs> => ({
  read: text => {
    const moved: Record<string, number> = {}
    for (const pair of text.split(',')) {
      const [name, raw = ''] = pair.split(':')
      const knob = KNOBS.find(k => k.key === name)
      if (knob && raw !== '' && Number.isFinite(Number(raw)))
        moved[knob.key] = clamp(Number(raw), knob.lo, knob.hi)
    }
    return { ...home, ...moved }
  },
  write: knobs =>
    KNOB_KEYS.filter(key => Math.abs(knobs[key]! - home[key]!) > 1e-4)
      .map(key => `${key}:${+knobs[key]!.toFixed(4)}`)
      .join(','),
})

const anyKnobs = (): Knobs =>
  Object.fromEntries(
    KNOBS.map(({ key, lo, hi }) => [
      key,
      LOOPS.some(l => l.fader === key) ? between(hi / 2, hi) : between(lo, hi),
    ]),
  )

const PRESET = slugCodec(LOOP_SLUGS)

// A knock on the set swings the camera round and jumps the mixer's delay.
const knocked = () => ({
  fbMix: 0.74,
  fbGain: 1.6,
  fbRotateDeg: either() * between(6, 16),
  fbShiftX: either() * between(0.03, 0.1),
  cfbDelayUs: between(3, 9),
  cfbFilterBoost: 3,
})

export function FeedbackPanel({ engine, onWhack }: StoryProps) {
  const [chosen, setChosen] = useHashState('loop', PRESET, 0)
  const patch = patchOf(chosen)
  const home = knobsOn(patch)
  const [knobs, setKnobs] = useHashState('knobs', knobsCodec(home), home, () =>
    knobsOn(engine.getControls()),
  )
  const [more, setMore] = useHashState('more', flagCodec, false)
  const reopened = useReopened()
  const [lost, setLost] = useState(
    () => reopened && !holds(engine.getControls(), patch, KNOB_KEYS),
  )
  // Counts the picks, so picking the preset already chosen puts it on again.
  const [take, setTake] = useState(0)
  const pick = (index: number, to = knobsOn(patchOf(index))) => {
    setChosen(index)
    setKnobs(to)
    setLost(false)
    setTake(n => n + 1)
  }
  const cycle = usePresetCycle(() => pick((chosen + 1) % PRESETS.length))
  // A joystick on a loop whose fader is down brings the fader up, so moving
  // one always shows.
  const move = ({ fader, up }: Loop, to: Knobs) =>
    setKnobs(now => ({
      ...now,
      ...(now[fader]! < 0.1 ? { [fader]: up } : {}),
      ...to,
    }))
  // A joystick back at the preset's place. On a loop the preset leaves out, the
  // last one back takes the fader down with it, so the loop is off again.
  const rest = ({ fader, joysticks }: Loop, { x, y }: Joystick) =>
    setKnobs(now => {
      const next = { ...now, [x.key]: home[x.key]!, [y.key]: home[y.key]! }
      const out =
        home[fader]! < 0.1 &&
        joysticks.every(
          j =>
            next[j.x.key] === home[j.x.key] && next[j.y.key] === home[j.y.key],
        )
      return out ? { ...next, [fader]: home[fader]! } : next
    })
  useJolt({ engine, onWhack }, knocked)

  useEffect(() => {
    wear(engine, { patch, mod: KICKED })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [engine, chosen, take])

  useEffect(() => {
    engine.applyControls(knobs)
  }, [engine, knobs, chosen, take])

  return (
    <div className={styles.booth}>
      <div className={styles.row}>
        <ToggleButtonGroup
          label="Preset"
          options={LOOP_NAMES}
          value={lost ? -1 : chosen}
          onChange={index => {
            cycle.stop()
            pick(index)
          }}
        />
        <Button
          type="button"
          onClick={() => {
            cycle.stop()
            pick(Math.floor(Math.random() * PRESETS.length), anyKnobs())
          }}
        >
          Randomize
        </Button>
        <CyclePresets cycle={cycle} />
      </div>
      {lost ? <Changed onPutBack={() => pick(chosen)} /> : null}
      <div className={styles.row} role="group" aria-label="Hold to wreck it">
        <span className={styles.lineLabel} aria-hidden="true">
          Hold
        </span>
        <ThrowButtons engine={engine} throws={THROWS} />
      </div>
      {LOOPS.map(loop => (
        <label key={loop.name} className={styles.fader}>
          {loop.name}
          <Range
            min={0}
            max={loop.max}
            step={0.01}
            value={knobs[loop.fader]!}
            onTurn={amount =>
              setKnobs(now => ({ ...now, [loop.fader]: amount }))
            }
          />
        </label>
      ))}
      <Pads>
        {LOOPS.flatMap(loop =>
          loop.joysticks
            .filter(joystick => more || joystick.front)
            .map(joystick => {
              const { title, x, y } = joystick
              return (
                <XYPad
                  key={title}
                  label={`${title} joystick`}
                  title={title}
                  x={x}
                  y={y}
                  at={{ x: knobs[x.key]!, y: knobs[y.key]! }}
                  home={{ x: home[x.key]!, y: home[y.key]! }}
                  onMove={at => move(loop, { [x.key]: at.x, [y.key]: at.y })}
                  onHome={() => rest(loop, joystick)}
                />
              )
            }),
        )}
      </Pads>
      <div className={styles.row}>
        <MoreButton of="joysticks" more={more} onChange={setMore} />
      </div>
    </div>
  )
}
