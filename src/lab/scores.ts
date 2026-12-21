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
