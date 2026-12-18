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
  // The picture a story brings itself for input A. It goes on the set the
  // first time the story is opened, and stays a choice beside the stations.
  backdrop?: {
    name: string
    url: string
    credit: { title: string; author: string; url: string }
  }
  Stage?: ComponentType<StoryProps>
  Panel?: ComponentType<StoryProps>
}
