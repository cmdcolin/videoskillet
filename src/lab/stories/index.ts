import { BoothPanel } from './booth'
import { ClickerPanel } from './clicker'
import { LoopPadPanel } from './loopPad'

import type { Story } from '../story'

export const STORIES: readonly Story[] = [
  {
    id: 'clicker',
    name: 'Channel clicker',
    hint: 'Flip channels with the remote, drag the rabbit ears to pull a station in, press CC for captions, and whack the set when it acts up.',
    says: 'Seven channels of public-domain TV from the Internet Archive, each with its own reception: Popeye and Woody Woodpecker on a clear station, 1950s commercials off tired tape, classroom films with UHF ghosts, Fleischer Superman on a fringe signal, Betty Boop through a mixer loop, dating advice on public access, and a scrambled premium channel. The empty channels between them are snow, and with the sound on the snow hisses, because the picture leaks into the sound. Each station transmits from its own tower, so the rabbit ears need aiming again on every channel. Off the bearing the signal weakens into snow and hiss, and one side gives a positive ghost and the other an inverted one. A passing plane reflects the signal as well: the picture flutters fast as it approaches, slows to a pulse overhead and speeds up again as it leaves. The set draws its own channel number and volume bar in green after decoding, so they hold still while the picture rolls. The stations send captions on line 21, transcribed with Whisper, and CC switches on the decoder, which reads them off the same weak signal as the picture. Power collapses the scan into one bright line that fades as the gun cuts off. Whacking the set jolts the yoke and knocks loose parts into new places: sometimes it fixes the picture, and sometimes it slants the picture, stains the colour or starts a loose contact crackling. Keys: digits, arrows for channel and volume, M, C, P, W, and Backspace for the previous channel.',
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
    drivesSet: true,
  },
  {
    id: 'loop',
    name: 'Loop pad',
    hint: 'Drag on the pad to turn and zoom the camera.',
    says: 'A camera pointed at its own monitor, on a set whose colour runs half a microsecond late, so every lap prints the hue a little further right. The pad is the camera on its tripod: sideways turns it and up and down zooms it, so you steer where the trails go while the loop keeps stacking colour.',
    calls: ['applyControls', 'setModSlots'],
    Panel: LoopPadPanel,
  },
  {
    id: 'booth',
    name: 'Photo booth',
    hint: 'Use your camera or a photo of your own as the source.',
    says: 'Your camera or a photo of your own goes in as the source. Holding the clean button previews the picture with every control at rest, without losing the look.',
    calls: ['setVideoSource', 'setImageSource', 'preview'],
    Panel: BoothPanel,
  },
]
