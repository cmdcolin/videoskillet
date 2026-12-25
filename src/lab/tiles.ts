// The lab's home page: a tile for each experiment. `line` says what a hand does
// there, and `open` is the rest of the link the tile opens. The tile's picture
// is recorded from that same link by scripts/labtiles.mjs, so record it again
// after changing `open`. The names repeat the experiments' own, because reading
// them from `STORIES` would load every panel before the first tile shows.
export interface Tile {
  id: string
  name: string
  line: string
  open?: string
  // The picture breaks to a beat, so the tile says there is music.
  sound?: boolean
}

// The ones that look like the most and need the least explaining. They stand
// first, larger than the rest.
export const FRONT: readonly Tile[] = [
  {
    id: 'chromakey',
    name: 'Chroma key',
    line: 'Key a dancer over a nebula and pile up the ghosts.',
  },
  {
    id: 'camera',
    name: 'Camera on the monitor',
    line: 'Point a camera at its own screen and steer the stripes.',
    open: 'show=fashion&clip=2',
  },
  {
    id: 'enhancer',
    name: 'Circuit-bent enhancer',
    line: 'Bend a circuit until every outline rings in rainbows.',
    open: 'show=fashion&clip=1',
  },
  {
    id: 'joystick',
    name: 'Video synth joystick',
    line: 'Throw the picture into neon waves with a joystick.',
    open: 'show=fashion&clip=1',
  },
]

export const REST: readonly Tile[] = [
  {
    id: 'feedback',
    name: 'Video feedback',
    line: 'Steer two loops, then hold a button and make them howl.',
    open: 'show=fire&clip=4',
  },
  {
    id: 'audioglitch',
    name: 'Audio-reactive glitches',
    sound: true,
    line: 'Play a beat, and every kick breaks the picture.',
    open: 'show=fashion&clip=0',
  },
  {
    id: 'bender',
    name: 'Bender and the TV',
    sound: true,
    line: 'Bend a synth, and its faults tear the picture.',
    open: 'show=fire&clip=4',
  },
  {
    id: 'pinmatrix',
    name: 'Pin matrix',
    line: 'Plug anything into anything, or let the board play itself.',
    open: 'show=fire&clip=10',
  },
  {
    id: 'vhs',
    name: 'VHS deck',
    line: 'Pause, search and chew a tape.',
    open: 'show=fashion&clip=1',
  },
  {
    id: 'torn',
    name: 'Torn picture',
    line: 'Shred the picture along its own outlines.',
    open: 'tear=grain&show=fashion&clip=1',
  },
  {
    id: 'dirtymixer',
    name: 'Dirty video mixer',
    line: 'Crash two tapes together through bare wires.',
    open: 'show=fashion&clip=2',
  },
  {
    id: 'pinchfont',
    name: 'Character generator faults',
    line: 'Pinch the caption chip until the letters melt.',
    open: 'show=fashion&clip=0',
  },
  {
    id: 'loosecable',
    name: 'Loose cable',
    line: 'Wiggle a plug until the colour falls apart.',
    open: 'show=fashion&clip=1',
  },
  {
    id: 'pirate',
    name: 'Pirate on your channel',
    line: 'Fight off a pirate station with the rabbit ears.',
    open: 'show=fashion&clip=2',
  },
  {
    id: 'dish',
    name: 'Satellite dish',
    line: 'Knock a satellite dish until static eats the picture.',
    open: 'dish=loop&show=fashion&clip=1',
  },
  {
    id: 'scrambler',
    name: 'Cable scrambler',
    line: 'Tune in a pay channel without the box.',
    open: 'show=fashion&clip=1',
  },
  {
    id: 'slantroll',
    name: 'Rolling and tearing picture',
    line: 'Twist the hold knobs until the picture rolls and leans.',
    open: 'show=fashion&clip=3',
  },
  {
    id: 'shortcircuit',
    name: 'Short circuit',
    line: 'Touch a loose wire to a live circuit board.',
    open: 'show=fashion&clip=5',
  },
  {
    id: 'magnet',
    name: 'Magnet on the glass',
    line: 'Drag a magnet over the glass.',
    open: 'show=fire&clip=6',
  },
]

export const TILES = [...FRONT, ...REST]

export const tileHash = ({ id, open }: Tile) =>
  `#story=${id}${open === undefined ? '' : `&${open}`}`

const CLIPS = 'https://myloveydove.com/videoskillet/lab-tiles/'

export const stillOf = ({ id }: Tile) => `/lab/tiles/${id}.webp`
export const clipOf = ({ id }: Tile) => `${CLIPS}${id}.mp4`
