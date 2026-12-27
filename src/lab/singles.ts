// The experiments that play one circuit, as the lab's home page lists them. `line`
// says what a hand does there, on the home page and over the experiment's own
// controls, and `open` is the rest of its link, with a clip
// that suits it. The names repeat the experiments' own, because reading them
// from `STORIES` would load every panel before the home page shows.
export interface Single {
  id: string
  name: string
  line: string
  open?: string
}

export const SINGLES: readonly Single[] = [
  {
    id: 'feedback',
    name: 'Video feedback',
    line: 'Steer two loops, then hold a button and make them howl.',
    open: 'show=fire&clip=4',
  },
  {
    id: 'camera',
    name: 'Camera on the monitor',
    line: 'Point a camera at its own screen and steer the stripes.',
    open: 'show=fashion&clip=2',
  },
  {
    id: 'joystick',
    name: 'Video synth joystick',
    line: 'Throw the picture into neon waves with a joystick.',
    open: 'show=fashion&clip=1',
  },
  {
    id: 'tapeloop',
    name: 'Portrait on a tape loop',
    line: 'Record a picture over itself until the pedals have eaten it.',
    open: '',
  },
  {
    id: 'enhancer',
    name: 'Circuit-bent enhancer',
    line: 'Bend a circuit until every outline rings in rainbows.',
    open: 'show=fashion&clip=1',
  },
  {
    id: 'tapeloop',
    name: 'Portrait on a tape loop',
    line: 'Record a picture over itself until the pedals have eaten it.',
    open: '',
  },
  {
    id: 'chromakey',
    name: 'Chroma key',
    line: 'Key a dancer over a nebula and pile up the ghosts.',
  },
  {
    id: 'audioglitch',
    name: 'Audio-reactive glitches',
    line: 'Play a beat, and every kick breaks the picture.',
    open: 'show=fashion&clip=0',
  },
  {
    id: 'bender',
    name: 'Bender and the TV',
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
    id: 'pedals',
    name: 'Picture through pedals',
    line: 'Play the picture as a sound and stomp guitar pedals on it.',
    open: 'show=fashion&clip=1',
  },
  {
    id: 'tapeloop',
    name: 'Portrait on a tape loop',
    line: 'Record a picture over itself until the pedals have eaten it.',
    open: '',
  },
  {
    id: 'vhs',
    name: 'VHS deck',
    line: 'Pause, search and chew a tape.',
    open: 'show=fashion&clip=1',
  },
  {
    id: 'tapeloop',
    name: 'Portrait on a tape loop',
    line: 'Record a picture over itself until the pedals have eaten it.',
    open: '',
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
    line: 'Clip two tapes onto one wire and watch them fight.',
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
    id: 'tapeloop',
    name: 'Portrait on a tape loop',
    line: 'Record a picture over itself until the pedals have eaten it.',
    open: '',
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
    id: 'tapeloop',
    name: 'Portrait on a tape loop',
    line: 'Record a picture over itself until the pedals have eaten it.',
    open: '',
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

export const singleHash = ({ id, open }: Single) =>
  `#story=${id}${open === undefined ? '' : `&${open}`}`
