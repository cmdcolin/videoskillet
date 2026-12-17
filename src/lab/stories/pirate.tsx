import { useEffect, useRef } from 'react'

import { CochannelBends } from '../../ui/LabDiagram'
import { usePictureOnB } from '../broadcast'
import { aimed, passed, PIRATE_START } from '../cochannel'
import { DrawingBench, SecondPicture } from './DrawingBench'

import type { Controls } from '../../core/controls'
import type { Engine } from '../../core/gpu/pipeline'
import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'
import type { Picture } from '../useLabEngine'

const PIRATE_CHANNEL = 13

const RESETS: readonly LabReset[] = [
  { label: 'distance', keys: ['rfCochannel'] },
  { label: 'offset', keys: ['rfCochannelKHz'] },
]

function PirateOwn({ engine, picture }: { engine: Engine; picture: Picture }) {
  usePictureOnB(engine, picture)
  return null
}

export function PiratePanel(props: StoryProps) {
  const { engine, ears, own } = props
  const bench = useRef<Controls | null>(null)
  const adapt = (controls: Controls) => {
    bench.current = controls
    return aimed(ears, controls)
  }

  useEffect(() => {
    if (bench.current !== null) engine.applyControls(aimed(ears, bench.current))
  }, [engine, ears])

  return (
    <>
      {own === null || own === undefined ? (
        <SecondPicture engine={engine} channel={PIRATE_CHANNEL} />
      ) : (
        <PirateOwn engine={engine} picture={own} />
      )}
      <DrawingBench
        engine={engine}
        name="pirate"
        start={PIRATE_START}
        resets={RESETS}
        adapt={adapt}
      >
        <CochannelBends passed={passed(ears)} />
      </DrawingBench>
    </>
  )
}
