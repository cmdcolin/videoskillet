import type { LoopPlace } from '../ui/controls'

export type LoopPart = LoopPlace | 'key'

export const LOOP_PARTS: {
  part: LoopPart
  tab: string
  name: string
  about: string
}[] = [
  {
    part: 'camera',
    tab: 'camera',
    name: 'camera loop',
    about: 'a camera pointed at the screen, fed back into the input',
  },
  {
    part: 'mixer',
    tab: 'mixer',
    name: 'mixer loop',
    about: 'the mixer’s output patched back into its own input',
  },
  {
    part: 'key',
    tab: 'key',
    name: 'colour key',
    about:
      'the camera keyed on a colour, filled from the mixer’s frame store; tap the picture to pick the colour',
  },
]
