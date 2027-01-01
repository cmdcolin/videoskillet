// The lab's experiments, with the strongest pictures first, and no two alike side
// by side on the home page's rows of three.
// `line` says what a hand does there, over the experiment's own controls, and
// `open` is the rest of its link, with a clip that suits it where it does
// not open on a still. The names repeat the
// experiments' own, because reading them from `STORIES` would load every panel
// before the home page shows.
export interface Single {
  id: string
  name: string
  line: string
  open?: string
  // Opens each time as it does the first, so a reader who left it with something
  // on finds it off.
  opensFresh?: true
}

export const SINGLES: readonly Single[] = [
  {
    id: 'stack',
    name: 'Stacked effects',
    line: 'Pile up faults over a dancer until the picture gives in.',
    open: 'preset=eaten',
  },
  {
    id: 'loosecable',
    name: 'Loose cable',
    line: 'Wiggle a plug until the colour falls apart.',
    open: 'lead=rca',
  },
  {
    id: 'scrambler',
    name: 'Cable scrambler',
    line: 'Tune in a pay channel without the box.',
    open: '',
  },
  {
    id: 'joystick',
    name: 'Video synth joystick',
    line: 'Break the picture into neon slabs with a joystick.',
    open: '',
  },
  {
    id: 'feedback',
    name: 'Video feedback',
    line: 'Steer two loops, then hold a button and make them howl.',
    open: 'show=fire&clip=3',
  },
  {
    id: 'enhancer',
    name: 'Circuit-bent enhancer',
    line: 'Bend a circuit until every outline rings in rainbows.',
    open: '',
  },
  {
    id: 'pinmatrix',
    name: 'Patch bay',
    line: 'Plug anything into anything, or let the board play itself.',
    open: 'pins=kick-tear,chaos-sag&rig=tearing',
  },
  {
    id: 'chromakey',
    name: 'Chroma key',
    line: 'Key a dancer over a nebula and pile up freeze frames.',
  },
  {
    id: 'torn',
    name: 'Torn picture',
    line: 'Shred the picture along its own outlines.',
    open: 'tear=grain',
  },
  {
    id: 'vhs',
    name: 'VHS deck',
    line: 'Pause, search and chew a tape.',
    open: '',
  },
  {
    id: 'pulledtape',
    name: 'Pulled tape',
    line: 'Pull a tape past its heads until a face slips apart.',
    open: '',
  },
  {
    id: 'magnet',
    name: 'Magnet on the glass',
    line: 'Drag a magnet over the glass, then take it off again.',
    open: 'over=dancer',
    opensFresh: true,
  },
  {
    id: 'dirtymixer',
    name: 'Dirty video mixer',
    line: 'Clip two tapes onto one wire and watch them fight.',
    open: '',
  },
  {
    id: 'audioglitch',
    name: 'Audio-reactive glitches',
    line: 'Play a beat, and every kick breaks the picture.',
    open: '',
  },
  {
    id: 'pinchfont',
    name: 'Glitchy captions',
    line: 'Tear a caption to shreds, or draw on the picture and tear that.',
    open: '',
  },
  {
    id: 'shortcircuit',
    name: 'Short circuit',
    line: 'Touch a loose wire to a live circuit board.',
    open: '',
  },
  {
    id: 'code',
    name: 'Program a beat in JavaScript',
    line: 'Write a beat as code, and say what each hit does to the picture.',
    open: '',
  },
  {
    id: 'pedals',
    name: 'Guitar pedals on the picture',
    line: 'Play the picture as a sound and stomp guitar pedals on it.',
    open: '',
  },
  {
    id: 'camera',
    name: 'Camera on the monitor',
    line: 'Point a camera at its own screen and steer the stripes.',
    open: '',
  },
  {
    id: 'dish',
    name: 'Satellite dish',
    line: 'Knock a satellite dish until static eats the picture.',
    open: 'dish=loop',
  },
  {
    id: 'pirate',
    name: 'Pirate on your channel',
    line: 'Fight off a pirate station with the rabbit ears.',
    open: '',
  },
  {
    id: 'slantroll',
    name: 'Rolling and tearing picture',
    line: 'Twist the hold knobs until the picture rolls and leans.',
    open: '',
  },
  {
    id: 'tapeloop',
    name: 'Portrait on a tape loop',
    line: 'Record a picture over itself until the pedals have eaten it.',
    open: '',
  },
  {
    id: 'noinput',
    name: 'No-input television',
    line: 'Plug nothing in, and let the set howl at itself through guitar pedals.',
    open: '',
  },
]

// A page of the lab: one experiment, or a few that do one thing by different
// means, which the page has a row of buttons for. Its address and its picture in
// `public/lab/stills/` are those of the first.
export interface Page {
  id: string
  name: string
  kinds: readonly { id: string; name: string }[]
}

const SHARED: readonly Omit<Page, 'id'>[] = [
  {
    name: 'Video feedback',
    kinds: [
      { id: 'feedback', name: 'two loops' },
      { id: 'camera', name: 'hand-held camera' },
    ],
  },
  {
    name: 'Bad reception',
    kinds: [
      { id: 'scrambler', name: 'cable' },
      { id: 'dish', name: 'satellite' },
      { id: 'pirate', name: 'aerial' },
    ],
  },
  {
    name: 'Loose wire and hold knobs',
    kinds: [
      { id: 'shortcircuit', name: 'loose wire' },
      { id: 'slantroll', name: 'hold knobs' },
    ],
  },
  {
    name: 'Guitar pedals on the picture',
    kinds: [
      { id: 'pedals', name: 'a clip' },
      { id: 'tapeloop', name: 'a tape loop' },
      { id: 'noinput', name: 'nothing plugged in' },
    ],
  },
]

// In the order the home page and the sidebar have them.
export const PAGES: readonly Page[] = SINGLES.flatMap(({ id, name }) => {
  const shared = SHARED.find(page => page.kinds.some(kind => kind.id === id))
  if (shared === undefined) return [{ id, name, kinds: [{ id, name }] }]
  return shared.kinds[0]!.id === id ? [{ id, ...shared }] : []
})

export const pageOf = (story: string) =>
  PAGES.find(page => page.kinds.some(kind => kind.id === story))!

export const singleHash = ({ id, open }: Single) =>
  `#story=${id}${open === undefined ? '' : `&${open}`}`
