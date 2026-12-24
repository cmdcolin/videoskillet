// What a sound plays and when, for a sound whose notes are known: one of the
// lab's loops, a song a script hands over with its score, or a file whose
// score `songear.ts` worked out. The picture is played from the score, so
// every kick strikes it at full strength.

import type { AudioState } from './audiostate'

// The sixteenths in a bar.
export const BAR = 16

// The top of the note pins' swing, in semitones: the lab's acid line reaches
// it.
export const NOTE_TOP = 15

// Where a loop's kick, its backbeat and its hats fall, in sixteenths from the
// start of the loop, and the note its acid line starts on each step. The loop
// is rendered from its score and the picture is played from it too, so a pin
// on the kick moves on every kick. The backbeat is the voice that answers the
// kick: the clap or the snare, or the offbeat hat in a loop with neither. A
// note is in semitones above the line's root, and a step with no note is null.
export interface Score {
  stepSeconds: number
  // Seconds from the start of the sound to its first sixteenth. The lab's
  // own loops start on it; a song usually starts a little before.
  start?: number
  steps: number
  kick: readonly number[]
  backbeat: readonly number[]
  hat: readonly number[]
  notes: readonly (number | null)[]
}

// A song's score as a script hands it over: its tempo, where its first
// sixteenth falls, and the sixteenths, counted from 0, on which its kick, its
// backbeat and its hats play. A note is in semitones above the song's lowest,
// and a step with no note is null.
export interface SongScore {
  bpm: number
  start?: number
  steps: number
  kick: readonly number[]
  backbeat?: readonly number[]
  hat?: readonly number[]
  notes?: readonly (number | null)[]
}

const inSong = (name: string, steps: number, at: readonly number[]) => {
  for (const n of at)
    if (!Number.isInteger(n) || n < 0 || n >= steps)
      throw new Error(`${name} step ${n} is outside the song's ${steps} steps`)
  return at
}

// The score the lab plays a song from. A song with no backbeat answers its
// kick with its offbeat hats, as the lab's loops do, and its notes are scaled
// so its highest note reaches the top of the note pins' swing.
export const songScore = (song: SongScore): Score => {
  const { bpm, steps } = song
  if (!(bpm > 0)) throw new Error(`A song needs a tempo above 0, not ${bpm}`)
  if (!Number.isInteger(steps) || steps < 1)
    throw new Error(`A song needs a whole number of steps, not ${steps}`)
  const hat = inSong('hat', steps, song.hat ?? [])
  const backbeat = inSong('backbeat', steps, song.backbeat ?? [])
  const notes = song.notes ?? []
  const top = Math.max(1, ...notes.map(n => n ?? 0))
  return {
    stepSeconds: 60 / bpm / 4,
    start: song.start ?? 0,
    steps,
    kick: inSong('kick', steps, song.kick),
    backbeat: backbeat.length > 0 ? backbeat : hat.filter(n => n % 4 === 2),
    hat,
    notes: Array.from({ length: steps }, (_, n) => {
      const note = notes[n]
      return note === null || note === undefined
        ? null
        : (note / top) * NOTE_TOP
    }),
  }
}

// The bar beat falls on each bar's downbeat, and the phrase beat on the
// downbeat that starts each two bars.
export type Voice = 'kick' | 'backbeat' | 'hat' | 'bar' | 'phrase'

// The climb's phrase: two bars of sixteenths.
const PHRASE_STEPS = 32
// The most steps one look at the sound plays, so a tab that was hidden for a
// while comes back on the beat and leaves the steps it missed unplayed.
const MOST_STEPS = 4

// The step of a score a sound has reached, or null before its first.
export const stepAt = (score: Score, seconds: number): number | null => {
  const at = (seconds - (score.start ?? 0)) / score.stepSeconds
  return at < 0 ? null : Math.floor(at) % score.steps
}

// Plays the picture from a score. Each call reads how far the sound has got,
// strikes the onset envelope on every kick step it has reached, keeps the live
// detector out, sets the note
// as each one starts, and says where the two-bar phrase is.
export const scorePlayer = (
  audio: Pick<AudioState, 'strike' | 'holdDetector' | 'phrase' | 'note'>,
  hear: (voice: Voice) => void = () => {},
) => {
  let last = -1
  return (score: Score, seconds: number) => {
    audio.holdDetector()
    const step = stepAt(score, seconds)
    if (step === null) return
    const at = (seconds - (score.start ?? 0)) / score.stepSeconds
    audio.phrase = (at % PHRASE_STEPS) / PHRASE_STEPS
    if (step === last) return
    const behind = (step - last + score.steps) % score.steps
    const from = last < 0 || behind > MOST_STEPS ? step : last + 1
    for (let n = from; ; n++) {
      const s = n % score.steps
      if (last >= 0 && s % BAR === 0) hear('bar')
      if (last >= 0 && s % PHRASE_STEPS === 0) hear('phrase')
      if (score.kick.includes(s)) {
        audio.strike()
        hear('kick')
      }
      if (score.backbeat.includes(s)) hear('backbeat')
      if (score.hat.includes(s)) hear('hat')
      const note = score.notes[s]
      if (note !== null && note !== undefined)
        audio.note = (note / NOTE_TOP) * 2 - 1
      if (s === step) break
    }
    last = step
  }
}
