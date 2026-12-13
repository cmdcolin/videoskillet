import type { Engine } from '../core/gpu/pipeline'
import type { Ears } from './aerial'
import type { Picture } from './useLabEngine'
import type { ComponentType, Dispatch, SetStateAction } from 'react'

export interface StoryProps {
  engine: Engine
  showPicture: (picture: Picture) => void
  showPortrait: (graceMs?: number) => void
  ears: Ears
  on: boolean
  setOn: Dispatch<SetStateAction<boolean>>
  sound: boolean
  setSound: (sound: boolean) => void
  perch: HTMLElement | null
  note: HTMLElement | null
  onWhack: (heard: () => void) => () => void
}

export interface Story {
  id: string
  name: string
  group: string
  says: string
  reading?: readonly { title: string; url: string }[]
  drivesSet?: boolean
  Stage?: ComponentType<StoryProps>
  Panel?: ComponentType<StoryProps>
}
