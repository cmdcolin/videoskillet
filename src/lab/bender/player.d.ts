// The types of player.js, which scripts/benderpack.mjs bundles from bender's
// src/embed/index.ts. That file says what each one means.

export interface Tune {
  id: string
  name: string
  blurb: string
  across: string
  up: string
  start: readonly [x: number, y: number]
}

export type Voice =
  | 'kick'
  | 'snare'
  | 'hat'
  | 'clap'
  | 'tom'
  | 'bell'
  | 'open hat'
  | 'cymbal'

export interface Report {
  at: number
  hits: readonly Voice[]
  steps: number
  stepSecs: number
  note: number | null
  rail: number
  laps: number
  lapSecs: number
}

export type Hearing = (
  l: Float32Array,
  r: Float32Array,
  travel: Float64Array,
) => void

export interface Player {
  readonly node: AudioWorkletNode
  load: (id: string, x: number, y: number) => void
  move: (x: number, y: number) => void
  // A misspelt control throws.
  put: (patch: Readonly<Record<string, number>>) => void
  film: (
    length: number,
    fill: (l: Float32Array, r: Float32Array) => void,
    print?: boolean,
  ) => void
  noFilm: () => void
  turn: (speed: number) => void
  hand: (by: number | null) => void
  listen: (take: Hearing) => () => void
  run: (on: boolean) => void
  strike: (voice: Voice) => void
  hold: (name: string) => () => void
  kicks: () => boolean
  hash: () => string
}

export declare const tuneOf: (id: string) => Tune

export declare const createPlayer: (
  ctx: BaseAudioContext,
  hear: (report: Report) => void,
) => Player
