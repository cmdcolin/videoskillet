import { useEffect, useState } from 'react'

import { CochannelBends } from '../../ui/LabDiagram'
import { usePictureOnB } from '../broadcast'
import { aimed, keyedUp, passed, PIRATE_START } from '../cochannel'
import { Throws } from '../throws'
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
  { label: 'drift', keys: ['rfCochannelDriftKHz'] },
]

function PirateOwn({ engine, picture }: { engine: Engine; picture: Picture }) {
  usePictureOnB(engine, picture)
  return null
}

export function PiratePanel(props: StoryProps) {
  const { engine, ears, own } = props
  const [board, setBoard] = useState<Controls | null>(null)
  const adapt = (controls: Controls) => {
    setBoard(controls)
    return aimed(ears, controls)
  }

  useEffect(() => {
    if (board !== null) engine.applyControls(aimed(ears, board))
    // oxlint-disable-next-line react/exhaustive-deps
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
      <Throws
        engine={engine}
        label="Key the pirate"
        throws={[keyedUp(ears, board ?? PIRATE_START)]}
      />
    </>
  )
}
