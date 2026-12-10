import type { Engine } from '../core/gpu/pipeline'
import type { Ears } from './aerial'
import type { Picture } from './useLabEngine'
import type { ComponentType } from 'react'

export interface StoryProps {
  engine: Engine
  showPicture: (picture: Picture) => void
  showPortrait: () => void
  ears: Ears
}

export interface Story {
  id: string
  name: string
  hint: string
  says: string
  calls: readonly string[]
  aerial?: boolean
  Stage?: ComponentType<StoryProps>
  Panel?: ComponentType<StoryProps>
}
