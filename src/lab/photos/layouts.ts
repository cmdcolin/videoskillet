import type { Box, PhotoSize } from '../PhotoDevice'

const reaching = ([left, top, right, bottom]: Box, up: number): Box => [
  left,
  top - up,
  right,
  bottom,
]

export const REMOTE_SIZE: PhotoSize = { width: 520, height: 1162 }

export const REMOTE_KEYS = {
  power: reaching([113, 956, 191, 992], 26),
  mute: reaching([95, 528, 180, 562], 22),
  captions: reaching([219, 284, 308, 322], 22),
  previous: reaching([89, 369, 176, 405], 22),
  channelDown: [225, 446, 330, 482],
  channelUp: [330, 446, 434, 482],
  volumeDown: [225, 524, 330, 561],
  volumeUp: [330, 524, 434, 561],
  play: reaching([98, 605, 182, 641], 22),
  rewind: [225, 599, 327, 635],
  fastForward: [327, 599, 430, 635],
  pause: reaching([225, 672, 307, 709], 22),
  d1: reaching([106, 748, 185, 783], 26),
  d2: reaching([229, 748, 307, 783], 26),
  d3: reaching([348, 748, 427, 783], 26),
  d4: reaching([106, 817, 185, 851], 26),
  d5: reaching([229, 817, 307, 851], 26),
  d6: reaching([348, 817, 427, 851], 26),
  d7: reaching([106, 888, 185, 922], 26),
  d8: reaching([229, 888, 307, 922], 26),
  d9: reaching([348, 888, 427, 922], 26),
  d0: reaching([233, 956, 310, 992], 26),
} satisfies Record<string, Box>

export const VCR_SIZE: PhotoSize = { width: 1100, height: 474 }

export const VCR_KEYS = {
  rewind: [810, 342, 849, 374],
  play: [849, 342, 888, 375],
  fastForward: [888, 342, 938, 374],
  trackingDown: [221, 290, 241, 310],
  trackingUp: [245, 291, 267, 310],
  watch: [419, 307, 450, 339],
} satisfies Record<string, Box>

export const DECODER_SIZE: PhotoSize = { width: 1400, height: 538 }

export const DECODER_KNOB = {
  centre: { x: 978, y: 231.5 },
  diameter: 162,
  restDegrees: 27,
}
