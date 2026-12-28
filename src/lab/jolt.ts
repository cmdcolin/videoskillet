import { useEffect } from 'react'

import type { Controls } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'
import type { Jolt } from '../ui/LabDiagram'
import type { StoryProps } from './story'

const JOLT_FRAMES = 30
// A jolt on a kick clears before the next one, which the fast loop plays 24 frames
// later.
const KICK_FRAMES = 18

const healed = () => {}

export const between = (lo: number, hi: number) =>
  lo + Math.random() * (hi - lo)

export const either = () => (Math.random() < 0.5 ? -1 : 1)

const shakers = new Set<(jolt: Jolt) => void>()

// Every jolt as it starts, for the lab drawings to show while the engine runs it.
// The engine runs a jolt per rendered frame, and the drawing follows it on the
// clock at the frame rate the engine last reported.
export const onJolt = (shake: (jolt: Jolt) => void) => {
  shakers.add(shake)
  return () => {
    shakers.delete(shake)
  }
}

export const jolt = (
  engine: Engine,
  peak: Partial<Controls>,
  frames = JOLT_FRAMES,
) => {
  const fps = engine.getStats().fps
  const frameMs = 1000 / (fps > 0 ? fps : 60)
  for (const shake of shakers) shake({ peak, frames, frameMs })
  return engine.startFault({ peak, frames, cut: 0, onCut: healed })
}

// `onKick` is what a kick of the sound does in place of `peak`, for a whack that
// would flash the screen more than three times a second at the pace of a beat.
export function useJolt(
  { engine, onWhack }: Pick<StoryProps, 'engine' | 'onWhack'>,
  peak: (rest: Controls) => Partial<Controls>,
  frames = JOLT_FRAMES,
  onKick = peak,
) {
  useEffect(() =>
    onWhack(byKick => {
      jolt(
        engine,
        (byKick ? onKick : peak)(engine.getControls()),
        byKick ? Math.min(frames, KICK_FRAMES) : frames,
      )
    }),
  )
  useEffect(
    () => () => {
      jolt(engine, {}, 1)
    },
    [engine],
  )
}
