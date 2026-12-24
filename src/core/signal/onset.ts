// The live onset detector: hears each kick in a sound as it arrives, with only
// the last few hundredths of a second to go on.
//
// It measures how much each low tone has just risen, so a sustained bassline
// sits still while each kick punches. It reads the raw samples over a short
// window, because an analyser's spectrum is smoothed from frame to frame and
// that blurs the attack away. Every attack it takes for a kick strikes at full
// strength, so a steady kick moves the picture the same on every beat.
//
// It looks at the sound 120 times a second by the sound's own clock, whatever
// the frame rate, so a kick that lands while a slow frame is drawn is heard on
// the next one.
//
// Where the sound keeps a steady beat, `livebeat.ts` says which moments a kick
// is due at. An attack counts for more there, and for little or nothing where the
// kick has not been playing.
//
// The settings come from a search over eleven songs whose kicks were known from
// their scores (`songear.ts`), the same songs as a laptop's microphone hears
// them, and synthesized kicks.

import type { Due, LiveBeat } from './livebeat'

export const HOP = 1 / 120

// The kick's body, in Hz.
const TONES = [45, 65, 90, 120, 160]
// The window a tone is measured over. It leans on the newest sound, so an
// attack shows a few milliseconds sooner than in an even window.
const WINDOW_SECONDS = 0.026
const LEAN = 0.75
// The tones sit far below this, so the sound is averaged down to it first.
const LOW_RATE = 3000
// Loud beats count for more than quiet ones.
const CURVE = 1.5
// How many looks back an attack is measured from: 83 ms.
const BACK = 10
// An attack is a kick when it is this share of the usual big one. The usual is
// read from the biggest attack in each of the last few stretches of sound, so
// it settles on a new loudness within a bar or two of a drop or a break.
const SHARE = 0.55
const STRETCH = 8
const STRETCHES = 12
const USUAL = 0.75
// Looks after a kick before the next can strike: 180 ms. One this much bigger
// than the last strikes sooner, so a kick right behind a bass note is heard.
const REST = 22
const BIGGER = 1.5
const REST_BIGGER = 9
// Where the beat says a kick is due, one this share of the usual counts, and it
// may come right behind a bass note. Where one is unlikely, only a full one does.
const SHARE_DUE = 0.4
const SHARE_UNLIKELY = 0.9
// How big the song's kicks are is remembered from the ones that came where the
// beat had them, and the usual attack is taken for no less than this share of
// that. A break is quieter, and its bassline would soon pass for the usual kick.
// The size fades by half in this many looks with no kick, so the kicks are heard
// again after the sound is turned down, and each new one moves it this much.
const LIKE_KICKS = 0.8
const FADES = 16 / HOP
const LEARNS = 0.15
// An attack goes on growing for this many looks after it is first heard.
const GROWING = 6
// An attack has to be this much of the level it reaches, or a held note's own
// ripple counts as one when nothing else is playing.
const STEEP = 0.4
// The quietest attack that counts, as the level of a tone in the kick's band.
// Room noise stays under it.
const QUIETEST = 0.006 ** CURVE

// What is left of the envelope after a sixtieth of a second. It falls away in
// about a fifth of a second, so a kick punches and is over before the next one.
const HIT_RELEASE = 0.82

// What is left of the envelope after `seconds`. It goes by the clock, because
// the sound keeps its pace when the frames slow down.
export const hitLeft = (seconds: number) => HIT_RELEASE ** (seconds * 60)

const window = (size: number) => {
  const rise = Array.from({ length: size }, (_, n) => {
    const at = (n + 0.5) / size
    const angle = at < LEAN ? at / LEAN : 1 + (at - LEAN) / (1 - LEAN)
    return 0.5 - 0.5 * Math.cos(Math.PI * angle)
  })
  const sum = rise.reduce((a, b) => a + b, 0)
  return rise.map(v => (2 * v) / sum)
}

// The amplitude of each low tone over the end of `sound`, less its last `skip`
// samples.
export const lowTones = (sampleRate: number) => {
  const thin = Math.max(1, Math.round(sampleRate / LOW_RATE))
  const rate = sampleRate / thin
  const size = Math.round(WINDOW_SECONDS * rate)
  const shape = window(size)
  const low = new Float32Array(size)
  const waves = TONES.map(hz => {
    const turn = (2 * Math.PI * hz) / rate
    return {
      cos: Float32Array.from(shape, (v, n) => v * Math.cos(turn * n)),
      sin: Float32Array.from(shape, (v, n) => v * Math.sin(turn * n)),
    }
  })
  return {
    samples: size * thin,
    read: (sound: Float32Array, skip = 0): number[] => {
      const from = sound.length - skip - size * thin
      for (let n = 0; n < size; n++) {
        let sum = 0
        for (let k = 0; k < thin; k++) sum += sound[from + n * thin + k] ?? 0
        low[n] = sum / thin
      }
      return waves.map(({ cos, sin }) => {
        let re = 0
        let im = 0
        for (let n = 0; n < size; n++) {
          re += low[n]! * cos[n]!
          im += low[n]! * sin[n]!
        }
        return Math.hypot(re, im)
      })
    },
  }
}

export interface Onset {
  kick: boolean
  // The tones at the last few looks, oldest first.
  recent: readonly (readonly number[])[]
  // The biggest attack in each recent stretch, and the one being heard now.
  bigs: readonly number[]
  big: number
  held: number
  // Looks since the last kick, and how big that kick's attack was.
  since: number
  last: number
  // Whether the last kick came where one was due, and how big those are.
  due: boolean
  size: number
}

export const SILENT_ONSET: Onset = {
  kick: false,
  recent: [],
  bigs: [],
  big: 0,
  held: 0,
  since: REST,
  last: 0,
  due: false,
  size: 0,
}

// How far the tones have risen, each from its lowest over the recent looks.
const riseOf = (
  recent: readonly (readonly number[])[],
  now: readonly number[],
) =>
  recent.length === 0
    ? 0
    : now.reduce(
        (sum, v, i) => sum + v - Math.min(v, ...recent.map(then => then[i]!)),
        0,
      )

const usual = (bigs: readonly number[]) =>
  bigs.length === 0
    ? 0
    : bigs.toSorted((a, b) => a - b)[Math.floor(bigs.length * USUAL)]!

// One look, HOP after the one before, on the tones' levels now.
export const stepOnset = (
  s: Onset,
  tones: readonly number[],
  due: Due = 'unknown',
): Onset => {
  const now = tones.map(v => v ** CURVE)
  const rise = riseOf(s.recent, now)
  // A stretch ends when nothing bigger has come for a while.
  const grew = rise > s.big
  const over = !grew && s.held + 1 >= STRETCH
  const bigs =
    over && s.big > QUIETEST ? [...s.bigs, s.big].slice(-STRETCHES) : s.bigs
  const rested =
    s.since >= REST ||
    (s.since >= REST_BIGGER && (due === 'due' || rise > BIGGER * s.last))
  const share =
    due === 'due' ? SHARE_DUE : due === 'unlikely' ? SHARE_UNLIKELY : SHARE
  const kick =
    due !== 'off' &&
    rested &&
    rise > QUIETEST &&
    rise > STEEP * now.reduce((a, b) => a + b, 0) &&
    rise > share * Math.max(usual(bigs), LIKE_KICKS * s.size)
  return {
    kick,
    recent: [...s.recent, now].slice(-BACK),
    bigs,
    big: grew ? rise : over ? 0 : s.big,
    held: grew || over ? 0 : s.held + 1,
    since: kick ? 1 : s.since + 1,
    last: kick ? rise : s.since < GROWING ? Math.max(s.last, rise) : s.last,
    due: kick ? due === 'due' : s.due,
    size:
      !s.due || s.since !== GROWING
        ? s.size * 0.5 ** (1 / FADES)
        : s.size === 0
          ? s.last
          : s.size + (s.last - s.size) * LEARNS,
  }
}

// Follows a sound from frame to frame. `hear` takes the newest window of it and
// the time that window ends, and says whether a kick landed since the last call
// that the beat had not struck already.
export const kickEar = () => {
  let onset = SILENT_ONSET
  let rate = 0
  let tones = lowTones(48000)
  // How far the looks have got, on the sound's clock.
  let heardTo: number | null = null
  return {
    forget: () => {
      onset = SILENT_ONSET
      heardTo = null
    },
    hear: (
      sound: Float32Array,
      sampleRate: number,
      at?: number,
      beat: LiveBeat | null = null,
    ): boolean => {
      if (rate !== sampleRate) {
        rate = sampleRate
        tones = lowTones(rate)
      }
      const now = at ?? (heardTo ?? 0) + 1 / 60
      const most = 1 + Math.floor((sound.length - tones.samples) / rate / HOP)
      const due =
        heardTo === null || now < heardTo
          ? 1
          : Math.floor((now - heardTo) / HOP + 1e-6)
      const looks = Math.min(due, Math.max(1, most))
      // Looks stay a hop apart, and start again from now after a gap longer
      // than the window or a jump back.
      const end =
        looks === due && heardTo !== null && now >= heardTo
          ? heardTo + looks * HOP
          : now
      let kick = false
      for (let i = looks - 1; i >= 0; i--) {
        const skip = Math.round((now - end + i * HOP) * rate)
        const said = beat?.due(end - i * HOP)
        onset = stepOnset(onset, tones.read(sound, skip), said)
        const shown = onset.kick && said === 'due' && beat?.kicked() === false
        kick ||= onset.kick && !shown
      }
      if (looks > 0) heardTo = end
      return kick
    },
  }
}
