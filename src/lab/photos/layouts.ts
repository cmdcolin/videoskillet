import type { Box, PhotoSize } from '../PhotoDevice'

const reaching = (
  [left, top, right, bottom]: Box,
  up: number,
  down = 0,
): Box => [left, top - up, right, bottom + down]

export const REMOTE_SIZE: PhotoSize = { width: 520, height: 1154 }

export const REMOTE_KEYS = {
  power: reaching([78, 939, 164, 982], 26),
  mute: reaching([78, 496, 166, 530], 22),
  captions: reaching([212, 261, 303, 297], 22),
  setup: reaching([88, 270, 154, 291], 30, 4),
  select: reaching([349, 262, 437, 297], 22),
  source: reaching([80, 420, 164, 453], 36),
  previous: reaching([78, 341, 167, 377], 22),
  trackingDown: reaching([214, 339, 322, 376], 20, 19),
  trackingUp: reaching([322, 340, 432, 377], 20, 19),
  channelDown: reaching([214, 416, 322, 453], 20, 19),
  channelUp: reaching([322, 417, 432, 454], 20, 19),
  volumeDown: reaching([212, 493, 321, 531], 20, 18),
  volumeUp: reaching([321, 495, 432, 533], 20, 16),
  play: reaching([77, 572, 165, 609], 22),
  rewind: [210, 568, 317, 607],
  fastForward: [317, 570, 427, 609],
  stop: reaching([77, 642, 165, 682], 22),
  pause: reaching([208, 642, 295, 682], 22),
  record: reaching([340, 645, 425, 682], 22),
  d1: reaching([80, 718, 164, 757], 26),
  d2: reaching([209, 721, 294, 760], 26),
  d3: reaching([338, 725, 423, 763], 26),
  d4: reaching([77, 790, 161, 828], 26),
  d5: reaching([207, 794, 293, 832], 26),
  d6: reaching([337, 797, 423, 836], 26),
  d7: reaching([74, 865, 159, 904], 26),
  d8: reaching([205, 869, 291, 909], 26),
  d9: reaching([336, 873, 422, 913], 26),
  d0: reaching([207, 943, 293, 987], 26),
  enter: reaching([336, 943, 423, 987], 26),
} satisfies Record<string, Box>

export const DECODER_SIZE: PhotoSize = { width: 1400, height: 538 }

export const DECODER_KNOB = {
  centre: { x: 978, y: 231.5 },
  diameter: 162,
  restDegrees: 27,
}

export const DIMMER_SIZE: PhotoSize = { width: 420, height: 704 }

export const DIMMER_HANDLE = {
  left: 120.2,
  topAtFull: 187.4,
  topAtOff: 400,
  width: 175,
  height: 82,
}

export const DIMMER_PADDLE: Box = [119, 501, 295, 554]

export const MIXER_SIZE: PhotoSize = { width: 450, height: 530 }

export const MIXER_TBAR = {
  handle: { left: 80, top: 129, width: 189, height: 71 },
  arm: { left: 166, top: 189, width: 40, foot: 470 },
  travel: 140,
}

export const MIXER_GAIN_DOT = {
  centre: { x: 321, y: 73 },
  radius: 9,
  squash: 0.8,
  size: 9,
}

export const MIXER_GAIN_KNOB: Box = [294, 56, 344, 112]
