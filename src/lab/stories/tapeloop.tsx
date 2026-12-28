import { pictureBoard } from '../boardSpec'
import { withDrums } from '../drumMachine'
import { LOOP_BOARD, LOOP_PEDALS } from '../loopPedals'
import { PictureBoard } from '../PictureBoard'

import type { Drums } from '../drumMachine'
import type { StoryProps } from '../story'

const BOARD = pictureBoard({
  id: 'tapeloop',
  pedals: LOOP_PEDALS,
  under: LOOP_BOARD,
  loop: true,
})

export const TapeloopPanel = withDrums(function Tapeloop(
  props: StoryProps & { drums: Drums },
) {
  return <PictureBoard {...props} board={BOARD} />
})
