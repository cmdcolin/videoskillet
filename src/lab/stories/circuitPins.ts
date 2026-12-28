export const BOARD = { w: 320, h: 220 }

// The metal frame the board is bolted to, which is the set's ground.
export const CHASSIS = 34

export const VIEW = { w: BOARD.w, h: BOARD.h + CHASSIS }

// Where each circuit has a bare point on the board, in the order the engine
// numbers its contact points (core/signal/clip.ts). The engine's fifth, the
// video output, only turns the colour up, so the board leaves it out.
export const PINS = [
  { slug: 'sync', name: 'sync', x: 62, y: 70 },
  {
    slug: 'vertical',
    name: 'vertical',
    x: 74,
    y: 164,
  },
  {
    slug: 'supply',
    name: 'high voltage',
    x: 256,
    y: 156,
  },
  {
    slug: 'chroma',
    name: 'colour',
    x: 160,
    y: 104,
  },
] as const
