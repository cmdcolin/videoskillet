// Learns the beat of a sound that arrives as it plays: a microphone, a shared
// tab, a clip. `songear.ts` works a score out from a whole file, and it does as
// well on the last half minute of a live one. Music repeats its bar, so the
// sixteenths the kick has been playing are the ones it is about to play. The
// picture is struck for them ahead of the sound, and the detector is told which
// attacks to expect.

import { EAR_RATE } from './songear'
import { BAR, scoreAt } from './songscore'

import type { SongScore } from './songscore'

// Works a score out from a mono sound at EAR_RATE, off the main thread.
export type HearSound = (
  sound: Float32Array<ArrayBuffer>,
) => Promise<SongScore | null>

// What the beat says of a moment: a kick is due, one has played there lately, or
// none has. A beat that plays the same bar each time is sure of the last, and one
// that keeps changing calls it unlikely. With no beat, nothing is known.
export type Due = 'due' | 'unknown' | 'unlikely' | 'off'

const MEMORY_SECONDS = 30
const FIRST_SECONDS = 14
const AGAIN_SECONDS = 8
// The bars at the end of what was heard that say where the kick plays, and how
// many of them have to agree.
const BARS = 4
const AGREE = 2
// A beat is steady when this share of the kicks in its last few bars are the ones
// it plays in every bar.
const STEADY_BARS = 8
const STEADY = 0.9
// How far either side of its place on the grid a kick's attack shows.
const EARLY = 0.015
const LATE = 0.11
// A kick further behind than this is left to the detector.
const LATEST = 0.05
// A beat is let go when under half of the last few kicks it promised came, as
// at a change of song, and once it is this old.
const RECORD = 6
const OLDEST_SECONDS = 40
// A longer gap in the sound, as when the tab was hidden, starts over.
const LONGEST_GAP_SECONDS = 2

const EVEN = [0, 0, 0, 0]

interface Beat {
  start: number
  step: number
  // How late each of the beat's sixteenths plays.
  swing: readonly number[]
  // The sixteenths of the bar the kick is about to play, and the ones it has
  // played on at all, which may play again.
  kick: readonly boolean[]
  open: readonly boolean[]
  steady: boolean
  heardAt: number
}

// The bar the kick has been playing, on the sound's own clock. `from` is when
// the sound that was heard starts.
export const beatOf = (
  score: SongScore,
  from: number,
  to: number,
): Beat | null => {
  const step = 15 / score.bpm
  const start = from + (score.start ?? 0)
  const bars = Math.floor((to - start) / step / BAR)
  const played = new Set(score.kick)
  const recent = Array.from({ length: BARS }, (_, i) => bars - BARS + i)
  const everyStep = Array.from({ length: BAR }, (_, n) => n)
  const kick = everyStep.map(
    n => recent.filter(bar => played.has(bar * BAR + n)).length >= AGREE,
  )
  const ever = new Set(score.kick.map(n => n % BAR))
  const same = Array.from({ length: STEADY_BARS }, (_, i) => bars - 1 - i)
    .map(bar => everyStep.map(n => played.has(bar * BAR + n)))
    .filter(bar => bar.includes(true))
    .flatMap(bar =>
      everyStep
        .filter(n => [bar[n], kick[n]].includes(true))
        .map(n => bar[n] === kick[n]),
    )
  return kick.includes(true)
    ? {
        start,
        step,
        swing: score.swing ?? EVEN,
        kick,
        open: everyStep.map(n => ever.has(n)),
        steady: same.filter(Boolean).length >= STEADY * same.length,
        heardAt: to,
      }
    : null
}

const timeOf = (
  { start, step, swing }: Pick<Beat, 'start' | 'step' | 'swing'>,
  n: number,
) => start + n * step + swing[((n % 4) + 4) % 4]!

// The sixteenth the beat has reached at `t`, counted from its start.
const stepBy = (beat: Beat, t: number) => {
  const even = Math.floor((t - beat.start) / beat.step)
  return [even + 1, even].find(s => t >= timeOf(beat, s)) ?? even - 1
}

const kicksOn = (steps: readonly boolean[], n: number) =>
  steps[((n % BAR) + BAR) % BAR]!

export const liveBeat = (hear: HearSound) => {
  // Twice as long as the ear needs, so the sound is moved down once in half a
  // minute.
  const most = MEMORY_SECONDS * EAR_RATE
  const memory = new Float32Array(most * 2)
  let filled = 0
  // The time the newest sample kept was played, and when the sound was last
  // sent to be heard.
  let keptTo: number | null = null
  let askedAt = 0
  let turn = 0
  let waiting = false
  let beat: Beat | null = null
  let step: number | null = null
  // The last step the detector struck on, and the last one struck ahead of it.
  // One step gets one strike.
  let struck: number | null = null
  let led: number | null = null
  let came: boolean[] = []
  // Whether the beat's next kick is still to come, and whether its last one did.
  let awaited = false
  let kept = false

  const forget = () => {
    turn++
    waiting = false
    filled = 0
    keptTo = null
    askedAt = 0
    beat = null
    step = null
    struck = null
    led = null
    came = []
    awaited = false
    kept = false
  }

  const ask = (at: number) => {
    const mine = turn
    const first = Math.max(0, filled - most)
    const from = at - (filled - first) / EAR_RATE
    waiting = true
    askedAt = at
    const heard = (song: SongScore | null) => {
      if (mine !== turn) return
      waiting = false
      // A sound that has changed its beat goes on with the last one.
      const score = song === null ? null : scoreAt(song, at - from)
      const next = score === null ? null : beatOf(score, from, at)
      if (next !== null) {
        const old = beat
        const moved = (n: number | null) =>
          n === null || old === null
            ? null
            : Math.round((timeOf(old, n) - next.start) / next.step)
        step = moved(step)
        struck = moved(struck)
        led = moved(led)
        beat = next
        came = []
      }
    }
    hear(memory.slice(first, filled)).then(heard, () => heard(null))
  }

  return {
    forget,
    // Keeps the sound that has arrived since the last call. `at` is when the
    // newest sample in `sound` was played.
    keep: (sound: Float32Array, sampleRate: number, at: number) => {
      if (keptTo !== null && (at < keptTo || at - keptTo > LONGEST_GAP_SECONDS))
        forget()
      const since = keptTo ?? at
      const count = Math.floor((at - since) * EAR_RATE)
      if (filled + count > memory.length) {
        memory.copyWithin(0, filled - most, filled)
        filled = most
      }
      const each = sampleRate / EAR_RATE
      const first = sound.length - (at - since) * sampleRate
      // Sound a slow frame let go by is kept as silence, which holds the rest
      // in time.
      for (let i = 0; i < count; i++) {
        const a = Math.floor(first + i * each)
        const b = Math.max(a + 1, Math.floor(first + (i + 1) * each))
        let sum = 0
        for (let k = a; k < b; k++) sum += sound[k] ?? 0
        memory[filled++] = sum / (b - a)
      }
      keptTo = since + count / EAR_RATE
      if (
        !waiting &&
        filled >= FIRST_SECONDS * EAR_RATE &&
        at - askedAt >= AGAIN_SECONDS
      )
        ask(keptTo)
      if (beat !== null && at - beat.heardAt > OLDEST_SECONDS) beat = null
    },
    // Whether a kick's attack would show at `t`.
    due: (t: number): Due => {
      if (beat === null) return 'unknown'
      const now = stepBy(beat, t + EARLY)
      const played = kicksOn(beat.kick, now) && t - timeOf(beat, now) <= LATE
      if (awaited && !(played && now === step)) {
        awaited = false
        kept = false
      }
      if (played && now !== step) {
        step = now
        awaited = true
        came = [...came, false].slice(-RECORD)
        if (
          came.length === RECORD &&
          came.filter(Boolean).length < RECORD / 2
        ) {
          beat = null
          awaited = false
          askedAt = -Infinity
          return 'unknown'
        }
      }
      if (played) return now === struck ? 'off' : 'due'
      if (kicksOn(beat.open, now)) return 'unknown'
      return beat.steady ? 'off' : 'unlikely'
    },
    known: () => beat !== null,
    // Whether to strike for a kick that will have sounded by `t`. It goes by the
    // beat alone, so it stops when a kick does not come, as at a break, and goes
    // on once the detector has heard one again.
    lead: (t: number): boolean => {
      if (beat === null || !kept) return false
      const now = stepBy(beat, t)
      const fresh = now > Math.max(led ?? -Infinity, struck ?? -Infinity)
      const leads =
        fresh && kicksOn(beat.kick, now) && t - timeOf(beat, now) <= LATEST
      if (leads) led = now
      return leads
    },
    // Told of each kick the detector heard at a moment one was due, and says
    // whether it has yet to be struck.
    kicked: (): boolean => {
      struck = step
      awaited = false
      kept = true
      if (came.length > 0) came = [...came.slice(0, -1), true]
      return led !== step
    },
  }
}

export type LiveBeat = ReturnType<typeof liveBeat>
