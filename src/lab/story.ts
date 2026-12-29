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
  // Calls `heard` when the mallet hits the set. `byKick` says a kick of the sound
  // swung it, so a page whose whack plays a bass hit stays quiet: that hit would
  // be heard as the next kick.
  onWhack: (heard: (byKick: boolean) => void) => () => void
  // A story that plays sound takes an audio file dropped or pasted on the
  // page; every other file still goes to the picture.
  onSoundFile: (take: (file: File) => void) => () => void
  own?: Picture | null
  // The set is showing the story's own backdrop, and not a station or a picture
  // of the reader's.
  onBackdrop?: boolean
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
  // The picture a story brings itself for input A. It is on the set when the story
  // opens, and stays a choice beside the stations.
  backdrop?: {
    name: string
    url: string
    credit: { title: string; author: string; license: string; url: string }
  }
  // The controls the experiment edits, by name or by a prefix ending in `*`.
  // It writes only these, so it never resets what a script set beside them.
  owns: readonly string[]
  // What the page itself is moving, as routings and the board they move from,
  // so the app can carry on with it. Null while it moves nothing.
  moving?: () => Moving | null
  Stage?: ComponentType<StoryProps>
  Panel?: ComponentType<StoryProps>
}
