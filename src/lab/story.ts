import type { Controls } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'
import type { Ears } from './aerial'
import type { Picture } from './useLabEngine'
import type { ComponentType } from 'react'

export interface StoryProps {
  engine: Engine
  showPicture: (picture: Picture) => void
  // The TV guide channel the set is playing.
  channel: number
  ears: Ears
  on: boolean
  onWhack: (heard: () => void) => () => void
  // A story that plays sound takes an audio file dropped or pasted on the
  // page; every other file still goes to the picture.
  onSoundFile: (take: (file: File) => void) => () => void
  own?: Picture | null
}

export interface Story {
  id: string
  name: string
  group: string
  aerial?: boolean
  ownOnB?: boolean
  // The reader's own video on B comes up cut out by person rather than keyed
  // by colour.
  cutsOwnB?: boolean
  // The experiment is driven by sound, so the header's Audio menu calls for
  // one until the reader starts it.
  playsSound?: boolean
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
  // What its circuit has to have to work at all, put back each time the
  // reader comes back to it. The rest of its look is set up the first time.
  needs?: Partial<Controls>
  Stage?: ComponentType<StoryProps>
  Panel?: ComponentType<StoryProps>
}
