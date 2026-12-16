import type { Engine } from '../core/gpu/pipeline'
import type { Ears } from './aerial'
import type { Picture } from './useLabEngine'
import type { ComponentType, Dispatch, SetStateAction } from 'react'

export interface StoryProps {
  engine: Engine
  showPicture: (picture: Picture) => void
  ears: Ears
  on: boolean
  setOn: Dispatch<SetStateAction<boolean>>
  sound: boolean
  setSound: (sound: boolean) => void
  perch: HTMLElement | null
  note: HTMLElement | null
  onWhack: (heard: () => void) => () => void
  // A story that plays sound takes an audio file dropped or pasted on the
  // page; every other file still goes to the picture.
  onSoundFile: (take: (file: File) => void) => () => void
  own?: Picture | null
  // Steps the set's input on to the next of station, your file and camera.
  stepPicture: () => void
}

export interface Story {
  id: string
  name: string
  group: string
  says: string
  reading?: readonly { title: string; url: string }[]
  drivesSet?: boolean
  aerial?: boolean
  ownOnB?: boolean
  Stage?: ComponentType<StoryProps>
  Panel?: ComponentType<StoryProps>
}
