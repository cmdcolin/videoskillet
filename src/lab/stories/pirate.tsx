import { useEffect, useRef, useState } from 'react'

import { CochannelBends, PatchBench } from '../../ui/LabDiagram'
import { aimed, keyedUp, passed, PIRATE_START } from '../cochannel'
import { useDeckB } from '../deckB'
import { between, useJolt } from '../jolt'
import { anyTake } from '../shows'
import { Throws } from '../throws'
import { XYPad } from '../XYPad'
import { DrawingBench } from './DrawingBench'

import type { Controls } from '../../core/controls'
import type { LabReset } from '../../ui/LabDiagram'
import type { StoryProps } from '../story'
import type { Throw } from '../throws'
import type { PadAxis } from '../XYPad'

const PIRATE_CHANNEL = 13

// Beside the operator's own switch: the pirate's carrier wanders far off the
// station's, its sync generator lets go of the station's, and the aerial lead
// loses most of both.
const THROWS: readonly Throw[] = [
  {
    name: 'Drift the carrier',
    key: 's',
    peak: {
      rfCochannel: 1.6,
      rfCochannelKHz: 9,
      rfCochannelDriftKHz: 8,
      rfSnow: 0.12,
    },
    frames: 16,
  },
  {
    name: 'Unlock the pirate',
    key: 'd',
    peak: { bRollLps: 90, bLineHz: 250, rfCochannel: 1.5 },
    frames: 16,
  },
  {
    name: 'Pull the aerial',
    key: 'g',
    peak: { rfSnow: 0.5, rfCochannel: 1.5 },
    frames: 16,
  },
]

// The drawing's tower and carrier on one surface, where a thumb can find them.
const BEAT: PadAxis = {
  key: 'rfCochannelKHz',
  low: 'few bars',
  high: 'many bars',
  min: 0.1,
  max: 8,
  step: 0.02,
}

const NEARNESS: PadAxis = {
  key: 'rfCochannel',
  low: 'pirate far off',
  high: 'pirate close by',
  min: 0.1,
  max: 4,
  step: 0.05,
}

// A knock shakes the pirate's oscillator off its frequency.
const knocked = () => ({
  rfCochannel: 1.6,
  rfCochannelKHz: between(4, 10),
  rfCochannelDriftKHz: between(5, 8),
})

const RESETS: readonly LabReset[] = [
  { label: 'drift', keys: ['rfCochannelDriftKHz'] },
]

export function PiratePanel(props: StoryProps) {
  const { engine, ears, own } = props
  useJolt(props, knocked)
  const [board, setBoard] = useState<Controls | null>(null)
  const adapt = (controls: Controls) => {
    setBoard(controls)
    return aimed(ears, controls)
  }

  const deck = useDeckB()
  // The reader's picture goes back to A when the pirate is left.
  const sending = own !== null && own !== undefined
  const setDeck = useRef(deck.set)
  useEffect(() => {
    setDeck.current = deck.set
  })
  useEffect(
    () => () => {
      if (sending) setDeck.current(null)
    },
    [sending],
  )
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
        <PatchBench>
          {(patch, at) => (
            <XYPad
              label="Pirate"
              x={BEAT}
              y={NEARNESS}
              at={{ x: at.rfCochannelKHz, y: at.rfCochannel }}
              home={{
                x: PIRATE_START.rfCochannelKHz,
                y: PIRATE_START.rfCochannel,
              }}
              onMove={to => patch({ rfCochannelKHz: to.x, rfCochannel: to.y })}
            />
          )}
        </PatchBench>
        <CochannelBends passed={passed(ears)} />
      </DrawingBench>
      <Throws
        engine={engine}
        label="Key the pirate"
        throws={[keyedUp(ears, board ?? PIRATE_START), ...THROWS]}
      />
    </>
  )
}
