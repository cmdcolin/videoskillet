export const BARS = 4
export const BAR = 16
const BREAKS = [0, 6, 10]
const SNARES = [4, 12]

// The acid line, a sixteenth to a step, in semitones above A1. A rest is null.
export const ACID: readonly (number | null)[] = [
  null,
  0,
  12,
  0,
  null,
  0,
  3,
  12,
  null,
  0,
  12,
  7,
  null,
  0,
  15,
  10,
]

// The acid line's highest note, which the note pins read as the top of their
// swing.
export const ACID_TOP = 15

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

const stepsWhere = (hit: (bar: number, n: number) => boolean) => {
  const steps: number[] = []
  for (let bar = 0; bar < BARS; bar++)
    for (let n = 0; n < BAR; n++) if (hit(bar, n)) steps.push(bar * BAR + n)
  return steps
}

const NO_NOTES: readonly null[] = Array.from({ length: BARS * BAR }, () => null)

const score = (
  bpm: number,
  kick: (bar: number, n: number) => boolean,
  backbeat: (bar: number, n: number) => boolean,
  hat: (bar: number, n: number) => boolean,
  notes: readonly (number | null)[] = NO_NOTES,
): Score => ({
  stepSeconds: 60 / bpm / 4,
  steps: BARS * BAR,
  kick: stepsWhere(kick),
  backbeat: stepsWhere(backbeat),
  hat: stepsWhere(hat),
  notes,
})

const offbeat = (_: number, n: number) => n % 4 === 2

const rolls = (bar: number, n: number) => bar === BARS - 1 && n >= 8

export const TECHNO_SCORE = score(128, (_, n) => n % 4 === 0, offbeat, offbeat)

// The fast loop's hats run on every sixteenth, so its hat pins follow the open
// hat on each offbeat.
export const FAST_SCORE = score(
  150,
  (bar, n) => n % 4 === 0 && !rolls(bar, n),
  (bar, n) => n % 8 === 4 || rolls(bar, n),
  offbeat,
  Array.from({ length: BARS * BAR }, (_, at) => ACID[at % BAR] ?? null),
)

export const BREAKBEAT_SCORE = score(
  136,
  (_, n) => BREAKS.includes(n),
  (_, n) => SNARES.includes(n),
  offbeat,
)

// One part of the song: a run of bars that all play the same bar of each
// voice, in sixteenths from the start of the bar.
export interface SongPart {
  bars: number
  kick: readonly number[]
  clap: readonly number[]
  hat: readonly number[]
  acid: readonly number[]
}

const FOUR = [0, 4, 8, 12]
const BROKEN = [0, 3, 6, 8, 11, 14]
const TWO_AND_FOUR = [4, 12]
const OFFBEATS = [2, 6, 10, 14]
const SIXTEENTHS = Array.from({ length: BAR }, (_, n) => n)
const LINE = [1, 3, 7, 9, 11, 15]

// The song: an intro with no kick, a build whose last bar is a clap roll, a
// drop that breaks its kick in its second half, a break that rolls back in,
// and a second drop twice as long. Burst's scenes follow these bars.
export const SONG_PARTS: readonly SongPart[] = [
  { bars: 2, kick: [], clap: [], hat: OFFBEATS, acid: LINE },
  { bars: 3, kick: FOUR, clap: [], hat: OFFBEATS, acid: LINE },
  {
    bars: 1,
    kick: FOUR,
    clap: [8, 10, 12, 13, 14, 15],
    hat: SIXTEENTHS,
    acid: LINE,
  },
  { bars: 2, kick: FOUR, clap: TWO_AND_FOUR, hat: OFFBEATS, acid: LINE },
  { bars: 2, kick: BROKEN, clap: TWO_AND_FOUR, hat: SIXTEENTHS, acid: LINE },
  { bars: 1, kick: [], clap: [], hat: OFFBEATS, acid: LINE },
  {
    bars: 1,
    kick: [],
    clap: [0, 4, 8, 10, 12, 13, 14, 15],
    hat: SIXTEENTHS,
    acid: LINE,
  },
  { bars: 4, kick: FOUR, clap: TWO_AND_FOUR, hat: OFFBEATS, acid: LINE },
  { bars: 4, kick: BROKEN, clap: TWO_AND_FOUR, hat: SIXTEENTHS, acid: LINE },
]

export const SONG_BPM = 136

// Each bar of the song as the part it belongs to.
export const SONG_BAR_PARTS: readonly SongPart[] = SONG_PARTS.flatMap(part =>
  Array.from({ length: part.bars }, () => part),
)

export const SONG_BARS = SONG_BAR_PARTS.length

const songSteps = (voice: (part: SongPart) => readonly number[]) =>
  SONG_BAR_PARTS.flatMap((part, bar) => voice(part).map(n => bar * BAR + n))

// A bar with no clap takes its hats as the backbeat, as the step sequencer's
// loop does.
export const SONG_SCORE: Score = {
  stepSeconds: 60 / SONG_BPM / 4,
  steps: SONG_BARS * BAR,
  kick: songSteps(part => part.kick),
  backbeat: songSteps(part => (part.clap.length > 0 ? part.clap : part.hat)),
  hat: songSteps(part => part.hat),
  notes: SONG_BAR_PARTS.flatMap(part =>
    Array.from({ length: BAR }, (_, n) =>
      part.acid.includes(n) ? (ACID[n] ?? 0) : null,
    ),
  ),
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
        : (note / top) * ACID_TOP
    }),
  }
}
