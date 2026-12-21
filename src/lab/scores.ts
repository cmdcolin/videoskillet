export const BARS = 4
export const BAR = 16
const BREAKS = [0, 6, 10]
const SNARES = [4, 12]

// Where a loop's kick and its backbeat fall, in sixteenths from the start of
// the loop. The loop is rendered from its score and the picture is played
// from it too, so a pin on the kick moves on every kick. The backbeat is the
// voice that answers the kick: the clap or the snare, or the offbeat hat in a
// loop with neither.
export interface Score {
  stepSeconds: number
  steps: number
  kick: readonly number[]
  backbeat: readonly number[]
}

const stepsWhere = (hit: (bar: number, n: number) => boolean) => {
  const steps: number[] = []
  for (let bar = 0; bar < BARS; bar++)
    for (let n = 0; n < BAR; n++) if (hit(bar, n)) steps.push(bar * BAR + n)
  return steps
}

const score = (
  bpm: number,
  kick: (bar: number, n: number) => boolean,
  backbeat: (bar: number, n: number) => boolean,
): Score => ({
  stepSeconds: 60 / bpm / 4,
  steps: BARS * BAR,
  kick: stepsWhere(kick),
  backbeat: stepsWhere(backbeat),
})

const rolls = (bar: number, n: number) => bar === BARS - 1 && n >= 8

export const TECHNO_SCORE = score(
  128,
  (_, n) => n % 4 === 0,
  (_, n) => n % 4 === 2,
)

export const FAST_SCORE = score(
  150,
  (bar, n) => n % 4 === 0 && !rolls(bar, n),
  (bar, n) => n % 8 === 4 || rolls(bar, n),
)

export const BREAKBEAT_SCORE = score(
  136,
  (_, n) => BREAKS.includes(n),
  (_, n) => SNARES.includes(n),
)
