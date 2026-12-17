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
  says: string
  reading?: readonly { title: string; url: string }[]
  aerial?: boolean
  ownOnB?: boolean
  // Names the picture a story brings itself, in place of the stations.
  backdrop?: string
  Stage?: ComponentType<StoryProps>
  Panel?: ComponentType<StoryProps>
}
