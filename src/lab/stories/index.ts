import { AntennaStage } from './antenna'
import { BoothPanel } from './booth'
import { ClickerPanel } from './clicker'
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
    says: 'A TV remote over seven channels of public-domain TV from the Internet Archive: Popeye and Woody Woodpecker on a clear station, 1950s commercials off tired tape, classroom films with UHF ghosts, Fleischer Superman on a fringe signal, Betty Boop through a mixer loop that stacks her into negative stripes, dating advice on public access with a camera loop, and a scrambled premium channel showing Reefer Madness and Night of the Living Dead. Each visit tunes into a different show partway through, and the empty channels between them are snow. With the sound on, the set lets the picture leak into the sound, so the snow hisses. A change of channel passes through a weak, mistuned, rolling signal before the set locks onto the new station. Each station keys its channel number into its own picture with a character generator. The set draws its own channel number and volume bar in green on its raster after decoding, so they stay steady while the picture under them rolls. Use the remote, tap a listing, or type: digits tune, the up and down arrows change channel, left and right set the volume, M mutes, Backspace returns to the previous channel and P is the power key. Switching off collapses the scan into one bright line that fades as the gun cuts off, and switching on warms the gun up while the picture opens out of the line. The first press switches the sound on.',
    calls: [
      'setVideoSource',
      'applyControls',
      'setCaption',
      'setTvDisplay',
      'setSoundOut',
      'audioState.routeMedia',
      'audioState.setVolume',
    ],
    Panel: ClickerPanel,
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
