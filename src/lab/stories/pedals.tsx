import { pictureBoard } from '../boardSpec'
import { withDrums } from '../drumMachine'
import { PictureBoard } from '../PictureBoard'
import { PICTURE_PEDALS, SOCKETS } from '../picturePedals'

import type { Drums } from '../drumMachine'
import type { StoryProps } from '../story'

const BOARD = pictureBoard({
  id: 'pedals',
  pedals: PICTURE_PEDALS,
  under: SOCKETS,
  loop: false,
})

export const PedalsPanel = withDrums(function Pedals(
  props: StoryProps & { drums: Drums },
) {
  return <PictureBoard {...props} board={BOARD} />
})
