import { useEffect } from 'react'

import type { Controls } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'
import type { StoryProps } from './story'

const JOLT_FRAMES = 30

const healed = () => {}

export const between = (lo: number, hi: number) =>
  lo + Math.random() * (hi - lo)

export const either = () => (Math.random() < 0.5 ? -1 : 1)

export const jolt = (
  engine: Engine,
  peak: Partial<Controls>,
  frames = JOLT_FRAMES,
) => engine.startFault({ peak, frames, cut: 0, onCut: healed })

export function useJolt(
  { engine, onWhack }: Pick<StoryProps, 'engine' | 'onWhack'>,
  peak: (rest: Controls) => Partial<Controls>,
  frames = JOLT_FRAMES,
) {
  useEffect(() =>
    onWhack(() => {
      jolt(engine, peak(engine.getControls()), frames)
    }),
  )
  useEffect(
    () => () => {
      jolt(engine, {}, 1)
    },
    [engine],
  )
}
