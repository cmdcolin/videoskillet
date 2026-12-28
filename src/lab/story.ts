import type { Controls, ModSlot } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'
import type { Ears } from './aerial'
import type { Picture } from './useLabEngine'
import type { ComponentType } from 'react'

// One routing running on the engine's bay.
export interface Routing {
  // Its id on the engine, which `levels`, `fire` and `pull` take.
  key: number
  slot: ModSlot
  // The id the panel's own experiment patched it under, or undefined for one
  // that a script or another experiment patched.
  own: number | undefined
  script: boolean
}

// Everything on the engine's bay, whoever patched it: the experiment on
// screen, one opened before it, or a script calling `vf.setModSlots`.
export interface Bay {
  subscribe: (heard: () => void) => () => void
  // The same array until the bay changes.
  routings: () => readonly Routing[]
  // Each routing's wave as the last frame ran it, by key. Reading it also
  // looks for a script's write, so a panel that draws it every frame hears of
  // one a frame later.
  levels: () => ReadonlyMap<number, number>
  // Heard before `subscribe` when a script has rewritten the bay, so a panel
  // can drop the routings the script took out.
  onScript: (heard: () => void) => () => void
  fire: (key: number) => void
  pull: (key: number) => void
  pullScript: () => void
}

export interface StoryProps {
  engine: Engine
  bay: Bay
  showPicture: (picture: Picture) => void
  // The TV guide channel the set is playing.
  channel: number
  ears: Ears
  on: boolean
  // The reader has turned the effect off, which shows a stock board. An
  // experiment that changes the picture on A itself puts it back meanwhile.
  plain?: boolean
  onWhack: (heard: () => void) => () => void
  // A story that plays sound takes an audio file dropped or pasted on the
  // page; every other file still goes to the picture.
  onSoundFile: (take: (file: File) => void) => () => void
  own?: Picture | null
}

export interface Moving {
  from: Partial<Controls>
  slots: readonly ModSlot[]
}

export interface Story {
  id: string
  name: string
  aerial?: boolean
  ownOnB?: boolean
  // The experiment works on two pictures, so the header keeps the second one's
  // menu in view. On the others it is one of the further controls.
  second?: boolean
  // The reader's own video on B comes up cut out by person rather than keyed
  // by colour.
  cutsOwnB?: boolean
  // The experiment is driven by sound, so the header's Audio menu calls for
  // one until the reader starts it.
  playsSound?: boolean
  // The picture is whole until a sound breaks it, so the set shows a play
  // button until the reader starts one.
  restsInSilence?: boolean
  // The sound is the picture on A, played through bender, so the set shows the
  // play button whenever it is not playing.
  playsPicture?: boolean
  // What that button says, where it is not the picture on A that plays.
  playLabel?: string
  // The picture a story brings itself for input A. It goes on the set the
  // first time the story is opened, and stays a choice beside the stations.
  backdrop?: {
    name: string
    url: string
    credit: { title: string; author: string; url: string }
  }
  // The controls the experiment edits, by name or by a prefix ending in `*`.
  // It writes only these, so it never resets what another experiment set up.
  owns: readonly string[]
  // The controls that go back to stock when the reader leaves, for a circuit no
  // other experiment has a knob to turn off, and the settings of the page that
  // would switch it on again when the reader comes back.
  takesOff?: { controls: readonly string[]; settings: readonly string[] }
  // What its circuit has to have to work at all, put back each time the
  // reader comes back to it. The rest of its look is set up the first time.
  needs?: Partial<Controls>
  // What the page itself is moving, as routings and the board they move from,
  // so the app can carry on with it. Null while it moves nothing.
  moving?: () => Moving | null
  Stage?: ComponentType<StoryProps>
  Panel?: ComponentType<StoryProps>
}
