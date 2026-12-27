import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../core/controls'
import { FAILING_SET } from './looks'
import { CLIPS } from './stories/chromakeyClips'

import type { Controls } from '../core/controls'
import type { Codec } from './hashParams'
import type { PadAxis } from './XYPad'

// Several circuits running at once over one keyed dancer. Alone each is an
// experiment of its own; together a loop feeds on the dancer and a fault bends
// the whole screen.

// A circuit the page can switch in, and the two controls its joystick turns.
export interface Circuit {
  slug: string
  name: string
  patch: Partial<Controls>
  x: PadAxis
  y: PadAxis
  // It takes over how the set finds its sync. Two of these at once mostly leave
  // a black or a white screen, so Randomize draws one at the most.
  sync?: true
  // What the keyer puts round the dancer. Only one can.
  fill?: true
  // It breaks the picture line by line, in the signal. Randomize always draws
  // one of these.
  breaks?: true
  // It feeds the picture back on itself, as most looks in the gallery
  // do. Randomize always draws one of these.
  loops?: true
  // It works on picture A, so it takes away whatever covers A.
  eatsA?: true
  // Circuits that lose the dancer in noise when they run with this one, which
  // Randomize keeps apart.
  drowns?: readonly string[]
  // The circuit this one needs under it. Randomize draws the two together, and
  // when another takes that one's place, this one goes out with it.
  wants?: string
  // Randomize leaves it out, because it bends or tints a whole picture.
  byHand?: true
}

// In the order they go onto the board. Several set the same few controls of the
// set, and the later one wins.
export const CIRCUITS: readonly Circuit[] = [
  {
    // The keyer fills round the dancer from a frame store that records her many
    // times a second, so she leaves copies. A little of picture A goes in with
    // each, so the old ones fade.
    slug: 'ghosts',
    name: 'Ghosts',
    fill: true,
    loops: true,
    patch: {
      bKeyFill: 2,
      bKeyFillFraming: 1,
      bKeyFillHueDeg: 30,
      bKeyFillMixA: 0.08,
      cfbHold: 5,
    },
    x: {
      key: 'cfbHold',
      low: 'few',
      high: 'many',
      min: 59,
      max: 3,
      step: 2,
    },
    y: {
      key: 'bKeyFillHueDeg',
      low: 'one colour',
      high: 'colour turns',
      min: 0,
      max: 45,
      step: 1,
    },
  },
  {
    // The keyer fills round the dancer from its matte generator, whose stock
    // level is a mid grey. The joystick turns the outline the keyer draws round
    // her, which shows best on black.
    slug: 'black',
    name: 'Black backdrop',
    fill: true,
    patch: { bKeyFill: 1, bKeyMatteY: 0.03, bKeyMatteHueDeg: 347 },
    x: {
      key: 'bKeyEdgeHueDeg',
      low: 'red',
      high: 'blue',
      min: 60,
      max: 350,
      step: 1,
    },
    y: {
      key: 'bKeyEdgeUs',
      low: 'thin outline',
      high: 'thick outline',
      min: 0.2,
      max: 3.5,
      step: 0.05,
    },
  },
  {
    // A tube camera films the set. Its orthicon rings each highlight with dark.
    slug: 'camera',
    name: 'Camera loop',
    loops: true,
    patch: {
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
    },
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
      min: 0.92,
      max: 1.1,
      step: 0.002,
    },
  },
  {
    // The mixer's output goes back in upside down, 60 lines on and keyed on
    // brightness, so whatever is bright comes back dark a little further along.
    // The settings are the gallery's My lord. The sync separator follows the
    // peak and the gain is fixed, because the loop's bright bands set the usual
    // ones hunting, which flashed the whole screen ten times a second. The weak
    // supply drags the lines sideways in their place.
    slug: 'mixer',
    name: 'Mixer loop',
    breaks: true,
    loops: true,
    eatsA: true,
    drowns: ['torn'],
    patch: {
      cfbMix: 1,
      cfbGain: -1.22,
      cfbDelayUs: 2.4,
      cfbLines: 60,
      cfbKey: 1,
      cfbKeyLevel: 53,
      cfbKeySoft: 10,
      cfbKeyExt: 1,
      cfbRing: 1,
      cfbGenlock: 1,
      syncSlicer: 1,
      agc: 0,
      hHold: 0.15,
      hvSagUs: 45,
    },
    x: {
      key: 'cfbDelayUs',
      low: 'close',
      high: 'far',
      min: 1.2,
      max: 8,
      step: 0.1,
    },
    y: {
      key: 'cfbKeyLevel',
      low: 'nibbles',
      high: 'devours',
      min: 78,
      max: 34,
      step: 1,
    },
  },
  {
    slug: 'enhancer',
    name: 'Bent enhancer',
    byHand: true,
    patch: {
      enhPeakMHz: 3.5,
      enhPeakQ: 0.77,
      enhPeakBoost: 0.7,
      enhScrapeMHz: 0.3,
    },
    x: {
      key: 'enhPeakMHz',
      low: 'broad',
      high: 'fine',
      min: 3.4,
      max: 3.62,
      step: 0.01,
    },
    y: {
      key: 'enhPeakBoost',
      low: 'soft',
      high: 'hard',
      min: 0.5,
      max: 1.3,
      step: 0.01,
    },
  },
  {
    // An oscillator sweeps a delay line in the backdrop's cable, and the set
    // takes its sync from there. The set keeps a plain sync circuit, because a
    // slower one straightens the sway.
    slug: 'sway',
    name: 'Sway',
    sync: true,
    patch: {
      syncSlicer: 0,
      hHold: 0.35,
      agc: 0,
      synthDelayUs: 12,
      synthAHz: 60,
      synthShape: 2,
      synthJitterUs: 8,
      synthDriftPct: 3,
    },
    x: {
      key: 'synthAHz',
      low: 'one bend',
      high: 'many bends',
      min: 40,
      max: 200,
      step: 1,
    },
    y: {
      key: 'synthDelayUs',
      low: 'sways',
      high: 'swings',
      min: 5,
      max: 15,
      step: 0.1,
    },
  },
  {
    // The tape has been eaten: its creases stick to the drum and jump free. The
    // sync separator follows the peak and the gain is fixed, for the reason
    // stories/vhs.tsx gives.
    slug: 'tape',
    name: 'Chewed tape',
    sync: true,
    breaks: true,
    patch: {
      tbWowNs: 2500,
      tbStickNs: 9000,
      headSwitchShiftUs: 8,
      headSwitchNoise: 1,
      dropoutRate: 10,
      dropoutLenUs: 40,
      shuttleX: 0.25,
      agc: 0,
      syncSlicer: 1,
      accLagLines: 30,
      afpcLagLines: 40,
    },
    x: {
      key: 'shuttleX',
      low: 'review',
      high: 'cue',
      min: -0.5,
      max: 2,
      step: 0.05,
    },
    y: {
      key: 'tbStickNs',
      low: 'creased',
      high: 'eaten',
      min: 2000,
      max: 12000,
      step: 100,
    },
  },
  {
    // The deck takes bright picture for dropouts and patches it with lines from
    // above, and its timebase corrector pulls each line to an edge it finds
    // there. The dancer is keyed hot so all of her trips it.
    slug: 'torn',
    name: 'Torn lines',
    breaks: true,
    drowns: ['ghosts', 'dish'],
    wants: 'black',
    patch: {
      misfireMode: 1,
      misfireLevelIre: 46,
      misfireNoiseIre: 16,
      misfireWanderUs: 3,
      relockPull: 0.4,
      bGain: 1.7,
      chromaGain: 2.8,
      noiseIre: 6,
    },
    x: {
      key: 'relockPull',
      low: 'in place',
      high: 'pulled apart',
      min: 0,
      max: 1,
      step: 0.01,
    },
    y: {
      key: 'misfireLevelIre',
      low: 'nicked',
      high: 'shredded',
      min: 70,
      max: 40,
      step: 1,
    },
  },
  {
    slug: 'roll',
    name: 'Lost hold',
    sync: true,
    patch: {
      hHold: 0.15,
      vHold: 0.15,
      vFreqHz: 60.9,
      syncBendUs: 7,
      hvSagUs: 22,
      hDetuneHz: 120,
      agc: 0,
      abl: 0.3,
      chromaGain: 2.2,
    },
    x: {
      key: 'hDetuneHz',
      low: 'leans left',
      high: 'leans right',
      min: 160,
      max: -160,
      step: 10,
    },
    y: {
      key: 'vFreqHz',
      low: 'rolls down',
      high: 'rolls up',
      min: 62.5,
      max: 57.5,
      step: 0.05,
    },
  },
  {
    // The high voltage sags under whatever is bright, so the dancer drags her
    // own lines sideways.
    slug: 'supply',
    name: 'Weak supply',
    patch: { hvSagUs: 45, hvRing: 0.6 },
    x: {
      key: 'hvSagUs',
      low: 'leans',
      high: 'wraps round',
      min: 14,
      max: 75,
      step: 1,
    },
    y: {
      key: 'hvRing',
      low: 'smooth',
      high: 'ripples',
      min: 0.2,
      max: 1,
      step: 0.02,
    },
  },
  {
    slug: 'dish',
    name: 'Bad dish',
    sync: true,
    breaks: true,
    drowns: ['ghosts', 'black'],
    patch: {
      dishOn: 1,
      dishOffMHz: 3.2,
      dishSnow: 0.2,
      agc: 0.25,
      syncSlicer: 1,
      bGain: 1.3,
      chromaGain: 3,
    },
    x: {
      key: 'dishOffMHz',
      low: 'eats shadows',
      high: 'eats highlights',
      min: -1.5,
      max: 4.5,
      step: 0.05,
    },
    y: {
      key: 'dishSnow',
      low: 'strong',
      high: 'weak',
      min: 0,
      max: 0.7,
      step: 0.01,
    },
  },
  {
    // Past a pull of about 0.3 every dancer comes out as the same rainbow comma.
    slug: 'magnet',
    name: 'Magnet',
    byHand: true,
    patch: {
      magField: 1.2,
      magPull: 0.14,
      magStain: 1.4,
      magReach: 0.32,
      magHold: 0.6,
    },
    x: {
      key: 'magPull',
      low: 'tugs',
      high: 'swallows',
      min: 0.03,
      max: 0.26,
      step: 0.005,
    },
    y: {
      key: 'magStain',
      low: 'bends',
      high: 'rainbows',
      min: 0.2,
      max: 2.4,
      step: 0.02,
    },
  },
]

const dancerOf = (name: (typeof CLIPS)[number]['label']) =>
  CLIPS.findIndex(c => c.label === name)

export const anyDancer = () => Math.floor(Math.random() * CLIPS.length)

// A circuit named here is on, with these settings over its own.
export type On = Readonly<Record<string, Partial<Controls>>>

export interface Stack {
  slug: string
  name: string
  dancer: number
  on: On
  // How fast the tile plays its clip. At full speed this one flickers near
  // three times a second over a quarter of the picture, the limit WCAG 2.3.1
  // sets.
  pace?: number
}

// Its trails are long and barely turn, so they stay behind the dancer.
const TRAILS = { fbMix: 0.72, fbGain: 1.12, fbZoom: 1.02, fbRotateDeg: 3 }

// Its copies are far apart and never fade. The store takes in picture A only for
// the second it spends starting up, so a loop on A dims the haze they start
// from and shows no more after that. It is a setting of these ghosts, and the
// Camera loop button puts in one that lasts.
const OLD_GHOSTS = {
  cfbHold: 29,
  bKeyFillHueDeg: 20,
  bKeyFillMixA: 0,
  ...CIRCUITS.find(c => c.slug === 'camera')!.patch,
  ...TRAILS,
}

// Each keeps the dancer recognizable while a different fault takes her apart.
export const STACKS: readonly Stack[] = [
  {
    slug: 'eaten',
    name: 'Eaten tape',
    dancer: dancerOf('flamenco'),
    on: { ghosts: OLD_GHOSTS, tape: {} },
    pace: 0.75,
  },
  {
    slug: 'torn',
    name: 'Torn skeleton',
    dancer: dancerOf('skeleton'),
    on: {
      black: {},
      tape: { shuttleX: 1, tbStickNs: 4500 },
      torn: {},
    },
  },
  {
    // The dish is tuned well to one side, so the nebula comes through as static
    // and the skater is the dark in it.
    slug: 'static',
    name: 'Skater in static',
    dancer: dancerOf('skater'),
    on: {
      camera: TRAILS,
      dish: {
        dishOffMHz: 3.6,
        dishSnow: 0.3,
        agc: 0.25,
        syncSlicer: 1,
        tbStickNs: 4500,
        aGain: 0.25,
        bGain: 1.3,
        chromaGain: 3,
      },
    },
  },
]

// The dancer keyed over the nebula with a bright border, on a worn tape and a
// tired set. A clean signal makes the faults look computed.
const KEYED: Partial<Controls> = {
  ...FAILING_SET,
  hvSagUs: 14,
  chromaGain: 1.9,
  crtSat: 1.3,
  crtBloom: 0.5,
  crtHalation: 0.4,
  scanBloom: 0.4,
  bKey: 1,
  bGain: 1,
  bGenlock: 1,
  bKeyHueDeg: 252,
  bKeyAcceptDeg: 40,
  bKeySpill: 0.8,
  bKeyEdge: 1,
  bKeyEdgeUs: 0.5,
  bKeyEdgeY: 0.7,
  bKeyEdgeHueDeg: 167,
  bKeyEdgeSat: 0.6,
}

// The camera loop runs on picture A, which the black matte covers. With both on,
// the camera's own picture takes A's place and fills round the dancer, so her
// trails are all there is behind her. Its gain is low enough that the trails
// fade before Torn lines takes them for the dancer.
const LOOP_ON_BLACK: Partial<Controls> = { bKeyFill: 0, fbMix: 1, fbGain: 0.6 }

// The ghosts let in only a little of A. With the loop on they take in more, and
// the camera's picture takes A's place there too, so what they gather is her
// own trails.
const LOOP_IN_GHOSTS: Partial<Controls> = {
  bKeyFillMixA: 0.3,
  fbMix: 1,
  fbGain: 0.9,
}

// The whole board, so nothing another experiment left on it shows through.
export const boardOf = (on: On): Controls => ({
  ...CIRCUITS.reduce<Controls>(
    (board, { slug, patch }) =>
      on[slug] === undefined ? board : { ...board, ...patch, ...on[slug] },
    { ...DEFAULT_CONTROLS, ...KEYED },
  ),
  ...('camera' in on && 'black' in on ? LOOP_ON_BLACK : {}),
  ...('camera' in on && 'ghosts' in on ? LOOP_IN_GHOSTS : {}),
})

export const namesOn = (on: On) =>
  CIRCUITS.filter(c => c.slug in on).map(c => c.name)

export const stackHash = ({ slug }: Stack) => `#story=stack&preset=${slug}`

// The preset only brings its dancer; the circuits are the draw's own.
export const anyStackHash = () => {
  const { slug } = STACKS[Math.floor(Math.random() * STACKS.length)]!
  return `#${new URLSearchParams({ story: 'stack', preset: slug, on: onCodec.write(anyOn()) })}`
}

const AXES = CIRCUITS.flatMap(({ x, y }) => [x, y])

export const limitsOf = ({ min, max }: PadAxis) =>
  [Math.min(min, max), Math.max(min, max)] as const

const own = (list: string) => {
  const settings: Partial<Controls> = {}
  for (const pair of list.split(',')) {
    const [name, raw = ''] = pair.split(':')
    const key = CONTROL_KEYS.find(k => k === name)
    const value = Number(raw)
    if (key === undefined || raw === '' || !Number.isFinite(value)) continue
    const axis = AXES.find(a => a.key === key)
    const [lo, hi] = axis === undefined ? [value, value] : limitsOf(axis)
    settings[key] = Math.min(hi, Math.max(lo, value))
  }
  return settings
}

// The circuits that are on, each with the settings of its own:
// `ghosts;magnet=magPull:0.12`.
export const onCodec: Codec<On> = {
  read: text => {
    const on: Record<string, Partial<Controls>> = {}
    for (const part of text === '' ? [] : text.split(';')) {
      const [slug = '', list = ''] = part.split('=')
      if (!CIRCUITS.some(c => c.slug === slug)) return null
      on[slug] = own(list)
    }
    return on
  },
  write: on =>
    CIRCUITS.flatMap(({ slug }) => {
      const settings = on[slug]
      if (settings === undefined) return []
      const list = Object.entries(settings)
        .map(([key, value]) => `${key}:${+value.toFixed(4)}`)
        .join(',')
      return [list === '' ? slug : `${slug}=${list}`]
    }).join(';'),
}

// On one of the axis's own steps, which keeps the frame store on odd frames.
const inside = ({ min, max, step }: PadAxis, roll: () => number) =>
  min + Math.round(((max - min) * roll()) / step) * step

// Whether one of the two would hide or replace what the other works on.
const covers = (a: Circuit, b: Circuit) =>
  (a.fill === true && (b.fill === true || b.eatsA === true)) ||
  (a.eatsA === true && b.fill === true)

const clash = (a: Circuit, b: Circuit) =>
  a === b ||
  (a.sync === true && b.sync === true) ||
  covers(a, b) ||
  a.drowns?.includes(b.slug) === true ||
  b.drowns?.includes(a.slug) === true

// What the keyer can put round the dancer in place of picture A.
export const FILLS = CIRCUITS.filter(c => c.fill)

const named = (slug: string) => CIRCUITS.find(c => c.slug === slug)!

// Switches a circuit in or out. One that fills round the dancer takes the place
// of the other, and the mixer loop takes the place of both. `as` is the settings
// of its own it comes back with.
export const flipped = (
  on: On,
  slug: string,
  as: Partial<Controls> = {},
): On => {
  const gone = Object.keys(on).filter(was => covers(named(slug), named(was)))
  const rest = Object.entries(on).filter(
    ([was]) =>
      was !== slug &&
      !gone.includes(was) &&
      !gone.some(out => out === named(was).wants),
  )
  return Object.fromEntries(slug in on ? rest : [...rest, [slug, as]])
}

// One circuit that breaks the signal, what it wants with it, a loop, and half
// the time one more, each joystick anywhere on its pad.
export const anyOn = (roll: () => number = Math.random): On => {
  const drawn: Circuit[] = []
  const draw = (suits: (c: Circuit) => boolean) => {
    const from = CIRCUITS.filter(
      c => suits(c) && !c.byHand && !drawn.some(d => clash(c, d)),
    )
    const next = from[Math.floor(roll() * from.length)]
    if (next !== undefined) drawn.push(next)
  }
  draw(c => c.breaks === true)
  draw(c => drawn.some(d => d.wants === c.slug))
  if (!drawn.some(d => d.loops)) draw(c => c.loops === true)
  if (roll() < 0.5)
    draw(c => c.wants === undefined || drawn.some(d => d.slug === c.wants))
  return Object.fromEntries(
    drawn.map(({ slug, x, y }) => [
      slug,
      { [x.key]: inside(x, roll), [y.key]: inside(y, roll) },
    ]),
  )
}
