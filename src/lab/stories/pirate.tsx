import { useEffect, useState } from 'react'

import { CochannelBends } from '../../ui/LabDiagram'
import { aimed, keyedUp, passed, PIRATE_START } from '../cochannel'
import { useDeckB } from '../deckB'
import { anyTake } from '../shows'
import { Throws } from '../throws'
import { DrawingBench } from './DrawingBench'

import type { Controls } from '../../core/controls'
import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'

const PIRATE_CHANNEL = 13

const RESETS: readonly LabReset[] = [
  { label: 'distance', keys: ['rfCochannel'] },
  { label: 'offset', keys: ['rfCochannelKHz'] },
  { label: 'drift', keys: ['rfCochannelDriftKHz'] },
]

export function PiratePanel(props: StoryProps) {
  const { engine, ears, own } = props
  const [board, setBoard] = useState<Controls | null>(null)
  const adapt = (controls: Controls) => {
    setBoard(controls)
    return aimed(ears, controls)
  }

  const deck = useDeckB()
  useEffect(() => {
    if (own !== null && own !== undefined)
      deck.set({ kind: 'picture', picture: own })
    else if (deck.spec === null || deck.spec.kind === 'picture')
      deck.set({ kind: 'station', channel: PIRATE_CHANNEL, take: anyTake() })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [own])

  useEffect(() => {
    if (board !== null) engine.applyControls(aimed(ears, board))
    // oxlint-disable-next-line react/exhaustive-deps
  }, [engine, ears])

  return (
    <>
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
