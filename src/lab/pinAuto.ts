// The pin matrix playing by itself. It watches the clip and the sound and
// plays the board as a person at the patch panel would: a new patch on each
// cut, the random walk as fast as the clip moves, the depth as high as the
// energy, and a strike on each beat. The patches keep to camera moves, sync
// and the scrambler, and with a sound playing the kick also strobes the
// picture, lifts its colour and tears the tape. Loop gain is left alone: it
// swings the colour loop's hue, and the board keeps the subject's colour.

import { HITS } from './hits'

import type { Watch } from './watch'

// The rig's colour loop at its own mix turns warm night footage yellow and dark
// shots magenta. While the board plays itself the loop runs this low, which
// keeps the subject's colour and leaves faint ghosts.
export const AUTO_LOOP_MIX = 0.25

export interface Scene {
  name: string
  pins: readonly string[]
  // A patch with the kick in it waits for sound, since the kick is silent
  // without it.
  beat?: boolean
}

export const SCENES: readonly Scene[] = [
  { name: 'drifting camera', pins: ['walk-camera', 'chaos-turn'] },
  { name: 'turning camera', pins: ['walk-turn', 'hold-camera', 'env-turn'] },
  { name: 'camera on a spring', pins: ['chaos-camera', 'env-turn'] },
  { name: 'tearing lines', pins: ['walk-camera', 'hold-line', 'chaos-turn'] },
  { name: 'rolling picture', pins: ['chaos-turn', 'env-field', 'walk-camera'] },
  {
    name: 'scrambled on the kick',
    pins: ['kick-scramble', 'walk-turn'],
    beat: true,
  },
  {
    name: 'rolling on the kick',
    pins: ['kick-field', 'chaos-camera'],
    beat: true,
  },
  {
    name: 'strobing on the kick',
    pins: ['kick-cable', 'kick-punch', 'walk-camera'],
    beat: true,
  },
  {
    name: 'acid colour on the kick',
    pins: ['kick-colour', 'hold-tint', 'chaos-zoom'],
    beat: true,
  },
  {
    name: 'tearing on the kick',
    pins: ['kick-tear', 'hold-line', 'walk-camera'],
    beat: true,
  },
]

export interface AutoState {
  scene: number
  changedAt: number
  // The hit played on the last cut, so the next cut plays another.
  lastHit: string
  hitAt: number
  // With sound on, a change waits here for the next kick, so the patch and its
  // hit land on the beat.
  waiting: { pins?: readonly string[]; hit?: string; said?: string } | null
  waitingSince: number
  // Long shots taken since the last hit, so every other one plays a hit.
  quiet: number
  // The hit envelope last look, to strike once per beat rather than once per
  // look while it is high.
  hit: number
  motion: number
  energy: number
}

export interface AutoMove {
  pins?: readonly string[]
  walkRate: number
  chaosRate: number
  depth: number
  strike: boolean
  // A one-shot hit to play over the board, by its slug in HITS.
  hit?: string
  said?: string
}

export const startAuto = (now: number): AutoState => ({
  scene: 0,
  changedAt: now,
  lastHit: '',
  hitAt: -Infinity,
  waiting: null,
  waitingSince: 0,
  quiet: 0,
  hit: 0,
  motion: 0,
  energy: 0,
})

// A cut changes the patch once the last one has had this long on screen, and
// a long shot changes it anyway after HOLD_S.
const MIN_S = 2.5
const HOLD_S = 6
const FRESH_S = 0.6
// How long a change waits for a kick before it lands anyway.
const WAIT_S = 1
// A strong beat plays a hit, no more often than this.
const HIT_GAP_S = 4
const BIG_BEAT = 1
// Past a depth of about 1, the envelope on loop gain drives the colour loop
// to black for seconds at a time, so the board keeps below it.
const DEPTH = { min: 0.45, max: 0.95 }
const BEAT = 0.6
const SOUND = 0.05

// The hits the board plays by itself. Channel change and lightning are mostly
// snow, which reads as a grey wash on footage, so a script can still play them
// and the board leaves them out.
const OWN_HITS = new Set(['punch', 'degauss', 'knock'])

const pickHit = (last: string, rand: () => number) => {
  const others = HITS.filter(h => OWN_HITS.has(h.slug) && h.slug !== last)
  return others[Math.floor(rand() * others.length)]!.slug
}

const hitName = (slug: string) => HITS.find(h => h.slug === slug)?.name ?? slug

const round = (v: number, step: number) =>
  Number((Math.round(v / step) * step).toFixed(2))

export function autoStep(
  state: AutoState,
  watch: Watch,
  now: number,
  rand: () => number = Math.random,
): { state: AutoState; move: AutoMove } {
  const sound = watch.level > SOUND
  const motion = state.motion + (watch.motion - state.motion) * 0.15
  const energy = Math.max(motion * 1.4, sound ? watch.level : 0)
  const smooth = state.energy + (Math.min(1, energy) - state.energy) * 0.1
  const onScreen = (now - state.changedAt) / 1000
  // Only a fresh cut changes the patch, so a change lands on the cut itself.
  const cut = watch.sinceCut < FRESH_S
  const beat = sound && watch.hit > BEAT && state.hit <= BEAT

  let { scene, changedAt, lastHit, hitAt, quiet, waiting, waitingSince } = state
  let said: string | undefined
  let pins: readonly string[] | undefined
  let hit: string | undefined
  if ((cut && onScreen >= MIN_S) || onScreen >= HOLD_S) {
    const open = SCENES.map((_, i) => i).filter(
      i => i !== scene && (sound || SCENES[i]!.beat !== true),
    )
    scene = open[Math.floor(rand() * open.length)] ?? scene
    changedAt = now
    pins = SCENES[scene]!.pins
    const name = SCENES[scene]!.name
    quiet = cut ? 0 : quiet + 1
    if (cut || quiet % 2 === 0) {
      hit = pickHit(lastHit, rand)
      said = `${cut ? 'The clip cut' : 'A long shot'}: ${hitName(hit)}, then ${name}`
    } else said = `A long shot, so the board went to ${name}`
  } else if (
    beat &&
    watch.hit > BIG_BEAT &&
    (now - hitAt) / 1000 >= HIT_GAP_S
  ) {
    hit = pickHit(lastHit, rand)
    said = `A big beat: ${hitName(hit)}`
  } else if (beat) said = 'A beat struck the envelope'
  if (hit !== undefined) lastHit = hit
  // On the beat: with sound on, a patch change and its hit wait for the next
  // kick, and land together on it.
  if (sound && pins !== undefined) {
    waiting = { pins, hit, said }
    waitingSince = now
    pins = undefined
    hit = undefined
    said = undefined
  } else if (
    waiting !== null &&
    (beat || (now - waitingSince) / 1000 >= WAIT_S)
  ) {
    ;({ pins, hit } = waiting)
    said =
      waiting.said === undefined ? undefined : `On the kick: ${waiting.said}`
    waiting = null
  }
  if (hit !== undefined) hitAt = now

  return {
    state: {
      scene,
      changedAt,
      lastHit,
      hitAt,
      quiet,
      waiting,
      waitingSince,
      hit: watch.hit,
      motion,
      energy: smooth,
    },
    move: {
      pins,
      walkRate: round(0.2 + 2.6 * motion, 0.05),
      chaosRate: round(sound ? 0.2 + 1.6 * watch.level : 0.4, 0.05),
      depth: round(DEPTH.min + (DEPTH.max - DEPTH.min) * smooth, 0.01),
      strike: beat,
      hit,
      said,
    },
  }
}
