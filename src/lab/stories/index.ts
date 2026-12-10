import { AntennaStage } from './antenna'
import { BoothPanel } from './booth'
import { ClickerStage } from './clicker'
import { LoopPadPanel } from './loopPad'

import type { Story } from '../story'

export const STORIES: readonly Story[] = [
  {
    id: 'antenna',
    name: 'Rabbit ears',
    says: 'Dragging the picture aims an antenna. The distance from a sweet spot sets how weak the signal is, so snow rises and sync starts to slip. The bearing sets the multipath, so one side of the room gives a positive ghost and the other an inverted one.',
    calls: ['superviseEngine', 'applyControls'],
    Stage: AntennaStage,
  },
  {
    id: 'clicker',
    name: 'Channel clicker',
    says: 'Each channel is a different look. Changing channel detunes the tuner and drops the signal, then eases both back over most of a second, so the picture dissolves into snow and comes back on the new station. Each station keys its channel number into its own picture with a character generator, so the number takes the same snow, ghosts and loops as everything behind it. The arrow keys change channel too.',
    calls: ['applyControls', 'setModSlots', 'setCaption'],
    Stage: ClickerStage,
  },
  {
    id: 'loop',
    name: 'Loop pad',
    says: 'A camera pointed at its own monitor, on a set whose colour runs half a microsecond late, so every lap prints the hue a little further right. The pad is the camera on its tripod: sideways turns it and up and down zooms it, so you steer where the trails go while the loop keeps stacking colour.',
    calls: ['applyControls', 'setModSlots'],
    Panel: LoopPadPanel,
  },
  {
    id: 'booth',
    name: 'Photo booth',
    says: 'Your camera or a photo of your own goes in as the source. Holding the clean button previews the picture with every control at rest, without losing the look.',
    calls: ['setVideoSource', 'setImageSource', 'preview'],
    Panel: BoothPanel,
  },
]
