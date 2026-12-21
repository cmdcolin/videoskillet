import { BAR } from '../core/signal/songscore'
import { ACID, BARS } from './scores'

import type { Score } from '../core/signal/songscore'
import type { Codec } from './hashParams'

// The step sequencer's voices, top row first. The kick strikes the picture's
// onset envelope, and the clap is the backbeat that strikes the envelope and
// ring pins. A pattern with no clap uses its hat as the backbeat.
export const VOICES = [
  { slug: 'kick', name: 'Kick' },
  { slug: 'clap', name: 'Clap' },
  { slug: 'hat', name: 'Hat' },
  { slug: 'acid', name: 'Acid' },
] as const

export type Voice = (typeof VOICES)[number]['slug']

export const STEPS_BPM = 136

// One bar of sixteenths for each voice, in the order of VOICES. The bar
// repeats for the loop's four bars.
export type Pattern = readonly (readonly boolean[])[]

const barOf = (on: readonly number[]) =>
  Array.from({ length: BAR }, (_, n) => on.includes(n))

export const FIRST_PATTERN: Pattern = [
  barOf([0, 4, 8, 12]),
  barOf([4, 12]),
  barOf([2, 6, 10, 14]),
  barOf([1, 3, 7, 9, 11, 15]),
]

export const voiceIndex = (slug: string) => {
  const index = VOICES.findIndex(v => v.slug === slug)
  if (index < 0)
    throw new Error(
      `No voice "${slug}": voices are ${VOICES.map(v => v.slug).join(', ')}`,
    )
  return index
}

export const withStep = (
  pattern: Pattern,
  voice: number,
  step: number,
  on: boolean,
): Pattern =>
  pattern.map((bar, v) =>
    v === voice ? bar.map((was, n) => (n === step ? on : was)) : bar,
  )

export const withBar = (
  pattern: Pattern,
  voice: number,
  steps: readonly number[],
): Pattern => pattern.map((bar, v) => (v === voice ? barOf(steps) : bar))

export const stepsOf = (bar: readonly boolean[]) =>
  bar.flatMap((on, n) => (on ? [n] : []))

const everyBar = (bar: readonly boolean[]) =>
  Array.from({ length: BARS }, (_, b) =>
    stepsOf(bar).map(n => b * BAR + n),
  ).flat()

export const stepsScore = (pattern: Pattern): Score => {
  const [kick, clap, hat, acid] = pattern
  return {
    stepSeconds: 60 / STEPS_BPM / 4,
    steps: BARS * BAR,
    kick: everyBar(kick!),
    backbeat: everyBar(clap!.some(Boolean) ? clap! : hat!),
    hat: everyBar(hat!),
    notes: Array.from({ length: BARS * BAR }, (_, at) =>
      acid![at % BAR] ? (ACID[at % BAR] ?? 0) : null,
    ),
  }
}

// Each voice's bar as four hex digits, step 1 in the high bit, joined by
// dashes: the first pattern reads `8888-0808-2222-5151`.
export const patternCodec: Codec<Pattern> = {
  read: text => {
    const parts = text.split('-')
    if (
      parts.length !== VOICES.length ||
      parts.some(p => !/^[0-9a-f]{4}$/.test(p))
    )
      return null
    return parts.map(p => {
      const bits = parseInt(p, 16)
      return Array.from(
        { length: BAR },
        (_, n) => (bits & (1 << (BAR - 1 - n))) !== 0,
      )
    })
  },
  write: pattern =>
    pattern
      .map(bar =>
        bar
          .reduce((bits, on, n) => (on ? bits | (1 << (BAR - 1 - n)) : bits), 0)
          .toString(16)
          .padStart(4, '0'),
      )
      .join('-'),
}
