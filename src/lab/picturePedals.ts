// bender's pedals as a picture goes through them, each with a pad that turns
// some of its knobs. The names and the settings are bender's own. The ranges are
// picked by what they do to a picture sent as `soundPicture.ts` sends it, with a
// line rate of 500 Hz.

export interface PicturePedal {
  id: string
  name: string
  // What it is, for a reader who has never seen bender.
  kind: string
  across: readonly [low: string, high: string]
  up: readonly [low: string, high: string]
  start: readonly [x: number, y: number]
  // bender's settings with the pad at `x`, `y`, each 0 to 1.
  patch: (x: number, y: number) => Readonly<Record<string, number>>
}

export const between = (from: number, to: number, t: number) =>
  from + (to - from) * t

// For a frequency or a time, so equal travel is an equal ratio.
export const sweep = (from: number, to: number, t: number) =>
  from * (to / from) ** t

// bender's six sockets, by the number of the bend in each, holding every bend a
// pedal below uses.
export const SOCKETS = {
  bendSlot0: 1,
  bendSlot1: 2,
  bendSlot2: 12,
  bendSlot3: 6,
  bendSlot4: 4,
  bendSlot5: 5,
}

export const PICTURE_PEDALS: readonly PicturePedal[] = [
  {
    id: 'boing',
    name: 'Boing',
    kind: 'spring reverb',
    across: ['short', 'long'],
    up: ['faint', 'drowned'],
    start: [0.25, 0.45],
    patch: (x, y) => ({
      revMix: between(0.2, 0.9, y),
      revDry: between(1, 0.5, y),
      revDecayS: sweep(0.4, 6, x),
      revWarble: x,
      revBoing: x,
    }),
  },
  {
    id: 'wraith',
    name: 'Wraith',
    kind: 'tape echo',
    across: ['soon', 'late'],
    up: ['one echo', 'piling up'],
    start: [0.7, 0.4],
    patch: (x, y) => ({
      delayMs: sweep(21, 137, x),
      dlyFb: between(0.1, 0.95, y),
      dlyMix: between(0.75, 0.6, y),
    }),
  },
  {
    id: 'gnash',
    name: 'Gnash',
    kind: 'distortion',
    across: ['smooth', 'harsh'],
    up: ['warm', 'blown out'],
    start: [0.5, 0.5],
    patch: (x, y) => ({
      stompMix: between(0.55, 0.75, y),
      // bender's screamer, muff and rat circuits.
      stompCircuit: [0, 2, 1][Math.min(Math.floor(x * 3), 2)]!,
      stompTone: between(0.4, 0.8, x),
      stompDrive: between(14, 36, y),
      stompLevel: between(-2, -10, y),
    }),
  },
  {
    id: 'comb',
    name: 'Comb',
    kind: 'comb filter',
    across: ['wide', 'tight'],
    up: ['one ghost', 'a crowd'],
    start: [0.55, 0.6],
    patch: (x, y) => ({
      combMix: 0.8,
      combHz: sweep(180, 1400, x),
      combFb: between(0.4, 0.97, y),
    }),
  },
  {
    id: 'screech',
    name: 'Screech',
    kind: 'resonant filter',
    across: ['fat stripes', 'fine stripes'],
    up: ['tinted', 'screaming'],
    start: [0.3, 0.45],
    patch: (x, y) => ({
      filtHz: sweep(600, 3600, x),
      filtRes: between(0.9, 1.6, y),
      filtMix: between(0.2, 0.45, y) - 0.17 * x * y,
    }),
  },
  {
    id: 'tape',
    name: 'Tape machine',
    kind: 'worn tape',
    across: ['steady', 'warped'],
    up: ['fresh', 'squealing'],
    start: [0.6, 0.5],
    patch: (x, y) => ({
      tapeMix: 1,
      tapeDrive: between(0, 10, y),
      tapeWow: between(0.1, 1, x),
      tapeFlutter: between(0.1, 0.7, y),
      tapeDrop: y,
      // The tape starts to squeal in the top half.
      tapeSqueal: Math.max(0, y - 0.5) * 1.6,
      tapePrint: 1 - x,
    }),
  },
  {
    id: 'tv',
    name: 'TV',
    kind: 'a second television',
    across: ['one picture', 'two pictures'],
    up: ['steady', 'tearing'],
    start: [1, 0.35],
    patch: (x, y) => ({
      tvMix: between(0.22, 0.42, y),
      // Its line rate: near half the picture's at one end, twice at the other.
      tvLine: between(251, 1002, x),
      tvTear: between(0.1, 0.65, y),
    }),
  },
  {
    id: 'chorale',
    name: 'Chorale',
    kind: 'chorus',
    across: ['slow', 'fast'],
    up: ['shimmer', 'swirl'],
    start: [0.4, 0.6],
    patch: (x, y) => ({
      ensMode: 1,
      ensMix: between(0.4, 0.8, y),
      ensDepth: between(0.4, 1, y),
      ensRate: sweep(0.15, 3, x),
    }),
  },
]
