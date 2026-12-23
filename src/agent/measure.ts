import { ACTIVE_HEIGHT, ACTIVE_WIDTH } from '../core/signal/constants'
import { cellsOf, readPicture } from './picture'

import type { Engine } from '../core/gpu/pipeline'
import type { PictureReading, Sample } from './picture'

type Measured = Pick<Engine, 'readFrame' | 'frameNo' | 'isDestroyed'> & {
  audioState: { hit: number }
}

const DEFAULT_SECONDS = 2
const MAX_SECONDS = 15
// Frames to let past first, so a control written just before is in the picture.
const SETTLE_FRAMES = 3
const SETTLE_MS = 1000
// A frame takes a refresh or two to come back, so waiting for each would miss
// every other one.
const IN_FLIGHT = 4

const pause = (ms: number) =>
  new Promise(resolve => {
    setTimeout(resolve, ms)
  })

// Watches the tube face for a few seconds and says what the picture did. The
// frames are read back only while this runs, so it costs nothing when nobody
// has asked. It waits for a few new frames first, which puts a change made just
// before the call into what it measures.
export async function measure(
  engine: Measured,
  seconds = DEFAULT_SECONDS,
): Promise<PictureReading> {
  if (typeof seconds !== 'number' || !(seconds > 0 && seconds <= MAX_SECONDS))
    throw new Error(
      `measure takes a number of seconds up to ${MAX_SECONDS}, not ${JSON.stringify(seconds)}`,
    )
  const asked = performance.now()
  const settled = engine.frameNo() + SETTLE_FRAMES
  while (
    engine.frameNo() < settled &&
    performance.now() - asked < SETTLE_MS &&
    !engine.isDestroyed
  )
    await pause(4)
  const reads: Promise<Sample | null>[] = []
  let waiting = 0
  const from = performance.now()
  let last = -1
  while (performance.now() - from < seconds * 1000 && !engine.isDestroyed) {
    const now = engine.frameNo()
    if (now === last || waiting === IN_FLIGHT) {
      await pause(4)
      continue
    }
    last = now
    const at = performance.now()
    const { hit } = engine.audioState
    waiting++
    reads.push(
      engine.readFrame().then(
        rgba => {
          waiting--
          return { at, hit, cells: cellsOf(rgba, ACTIVE_WIDTH, ACTIVE_HEIGHT) }
        },
        // The device went away under the read.
        () => null,
      ),
    )
  }
  const samples = await Promise.all(reads)
  return readPicture(samples.filter(s => s !== null))
}
