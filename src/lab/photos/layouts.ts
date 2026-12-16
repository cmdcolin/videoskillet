import type { Box, PhotoSize } from '../PhotoDevice'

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
