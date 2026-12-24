// Learns the beat of a sound that arrives as it plays: a microphone, a shared
// tab, a clip. `songear.ts` works a score out from a whole file, and it does as
// well on the last half minute of a live one. Music repeats its bar, so the
// sixteenths the kick has been playing are the ones it is about to play, and
// the detector is told which attacks to expect.

import { EAR_RATE } from './songear'
import { BAR, scoreAt } from './songscore'

import type { SongScore } from './songscore'

// Works a score out from a mono sound at EAR_RATE, off the main thread.
export type HearSound = (
  sound: Float32Array<ArrayBuffer>,
) => Promise<SongScore | null>

// What the beat says of a moment: a kick is due, none is, or it cannot say. A
// beat says none is due only once it has proved right.
export type Due = 'due' | 'off' | 'unknown'

const MEMORY_SECONDS = 30
const FIRST_SECONDS = 14
const AGAIN_SECONDS = 8
const AGAIN_HELD_SECONDS = 16
// The bars at the end of what was heard that say where the kick plays, and how
// many of them have to agree.
const BARS = 4
const AGREE = 2
// How far either side of its place on the grid a kick's attack shows.
const EARLY = 0.015
const LATE = 0.11
// A beat is let go when under half of the last few kicks it promised came, as
// at a change of song, and once it is this old.
const RECORD = 8
const OLDEST_SECONDS = 40
// A beat is trusted to say where no kick plays once it has foretold this much
// of what was heard next, with kicks this close to where it said.
const TRUST = 0.8
const SAME = 0.03
// A longer gap in the sound, as when the tab was hidden, starts over.
const LONGEST_GAP_SECONDS = 2

const EVEN = [0, 0, 0, 0]

interface Beat {
  start: number
  step: number
  // How late each of the beat's sixteenths plays.
  swing: readonly number[]
  kick: readonly boolean[]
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
  const kick = Array.from(
    { length: BAR },
    (_, n) => recent.filter(bar => played.has(bar * BAR + n)).length >= AGREE,
  )
  return kick.includes(true)
    ? { start, step, swing: score.swing ?? EVEN, kick, heardAt: to }
    : null
}

const timeOf = (
  { start, step, swing }: Pick<Beat, 'start' | 'step' | 'swing'>,
  n: number,
) => start + n * step + swing[((n % 4) + 4) % 4]!

// How well a beat foretold the kicks heard since: 1 when every kick fell where
// it said and it said no others.
export const agreement = (
  beat: Beat,
  score: SongScore,
  from: number,
  to: number,
) => {
  const heard = {
    start: from + (score.start ?? 0),
    step: 15 / score.bpm,
    swing: score.swing ?? EVEN,
  }
  const kicks = score.kick
    .map(n => timeOf(heard, n))
    .filter(t => t > beat.heardAt && t < to)
  const first = Math.ceil((beat.heardAt - beat.start) / beat.step)
  const last = Math.floor((to - beat.start) / beat.step)
  const told = Array.from({ length: last - first + 1 }, (_, i) => first + i)
    .filter(n => beat.kick[((n % BAR) + BAR) % BAR])
    .map(n => timeOf(beat, n))
  const met = told.filter(t => kicks.some(k => Math.abs(k - t) < SAME)).length
  return (2 * met) / Math.max(1, told.length + kicks.length)
}

// The kick step whose attack would show at `t`, counted from the beat's start,
// or null when none would.
const dueStep = (beat: Beat, t: number) => {
  const even = Math.floor((t + EARLY - beat.start) / beat.step)
  const n = [even + 1, even].find(s => t + EARLY >= timeOf(beat, s)) ?? even - 1
  return beat.kick[((n % BAR) + BAR) % BAR]! && t - timeOf(beat, n) <= LATE
    ? n
    : null
}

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
  // The last step a kick was struck on. One step gets one strike.
  let struck: number | null = null
  let came: boolean[] = []
  let trusted = false

  const forget = () => {
    turn++
    waiting = false
    filled = 0
    keptTo = null
    askedAt = 0
    beat = null
    step = null
    came = []
    trusted = false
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
      trusted =
        beat !== null &&
        score !== null &&
        agreement(beat, score, from, at) >= TRUST
      if (next !== null) {
        beat = next
        step = null
        struck = null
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
        at - askedAt >= (beat === null ? AGAIN_SECONDS : AGAIN_HELD_SECONDS)
      )
        ask(keptTo)
      if (beat !== null && at - beat.heardAt > OLDEST_SECONDS) beat = null
    },
    // Whether a kick's attack would show at `t`.
    due: (t: number): Due => {
      if (beat === null) return 'unknown'
      const now = dueStep(beat, t)
      if (now !== null && now !== step) {
        came = [...came, false].slice(-RECORD)
        if (
          came.length === RECORD &&
          came.filter(Boolean).length < RECORD / 2
        ) {
          beat = null
          return 'unknown'
        }
      }
      if (now !== null) step = now
      if (now !== null && now !== struck) return 'due'
      return trusted ? 'off' : 'unknown'
    },
    // Told of each kick the detector struck at a moment one was due.
    kicked: () => {
      struck = step
      if (came.length > 0) came = [...came.slice(0, -1), true]
    },
  }
}

export type LiveBeat = ReturnType<typeof liveBeat>
