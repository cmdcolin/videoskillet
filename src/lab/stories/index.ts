import { AudioglitchPanel } from './audioglitch'
import { CameraPanel, CameraStage } from './camera'
import { ChromakeyPanel, ChromakeyStage } from './chromakey'
import { NEBULA_CREDIT, NEBULA_URL } from './chromakeyClips'
import { DirtymixerPanel } from './dirtymixer'
import { EnhancerPanel } from './enhancer'
import { FeedbackPanel } from './feedback'
import { JoystickPanel, JoystickStage } from './joystick'
import { LoosecablePanel } from './loosecable'
import { PinchfontPanel } from './pinchfont'
import { PinmatrixPanel } from './pinmatrix'
import { PiratePanel } from './pirate'
import { ScramblerPanel } from './scrambler'
import { SlantrollPanel } from './slantroll'

import type { Story } from '../story'

export const STORIES: readonly Story[] = [
  {
    id: 'feedback',
    name: 'Video feedback',
    group: 'Studio equipment',
    Panel: FeedbackPanel,
  },
  {
    id: 'joystick',
    name: 'Video synth joystick',
    group: 'Studio equipment',
    Panel: JoystickPanel,
    Stage: JoystickStage,
  },
  {
    id: 'camera',
    name: 'Camera on the monitor',
    group: 'Studio equipment',
    Panel: CameraPanel,
    Stage: CameraStage,
  },
  {
    id: 'pinmatrix',
    name: 'Pin matrix',
    group: 'Studio equipment',
    Panel: PinmatrixPanel,
  },
  {
    id: 'dirtymixer',
    name: 'Dirty video mixer',
    group: 'Studio equipment',
    Panel: DirtymixerPanel,
  },
  {
    id: 'chromakey',
    name: 'Chroma key',
    group: 'Studio equipment',
    Panel: ChromakeyPanel,
    Stage: ChromakeyStage,
    backdrop: { name: 'Nebula', url: NEBULA_URL, credit: NEBULA_CREDIT },
  },
  {
    id: 'audioglitch',
    name: 'Audio-reactive glitches',
    group: 'Studio equipment',
    Panel: AudioglitchPanel,
  },
  {
    id: 'pinchfont',
    name: 'Character generator faults',
    group: 'Studio equipment',
    Panel: PinchfontPanel,
  },
  {
    id: 'enhancer',
    name: 'Circuit-bent enhancer',
    group: 'Between the station and the TV',
    Panel: EnhancerPanel,
  },
  {
    id: 'loosecable',
    name: 'Loose cable',
    group: 'Between the station and the TV',
    Panel: LoosecablePanel,
  },
  {
    id: 'pirate',
    name: 'Pirate on your channel',
    group: 'Between the station and the TV',
    Panel: PiratePanel,
    aerial: true,
    ownOnB: true,
  },
  {
    id: 'scrambler',
    name: 'Cable scrambler',
    group: 'Between the station and the TV',
    Panel: ScramblerPanel,
  },
  {
    id: 'slantroll',
    name: 'Rolling and tearing picture',
    group: 'Inside the TV',
    Panel: SlantrollPanel,
  },
]
