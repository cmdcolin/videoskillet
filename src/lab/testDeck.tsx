import { DeckBContext, useDeckBState } from './deck'
import { DeckBSource } from './deckB'

import type { Engine } from '../core/gpu/pipeline'
import type { ReactNode } from 'react'

// The lab's deck B around one experiment, for a test that renders the
// experiment on its own.
export function WithDeckB({
  engine,
  children,
}: {
  engine: Engine
  children: ReactNode
}) {
  const { deck, setVideo, setCutout } = useDeckBState()
  return (
    <DeckBContext value={deck}>
      <DeckBSource
        engine={engine}
        spec={deck.spec}
        onVideo={setVideo}
        onCutout={setCutout}
      />
      {children}
    </DeckBContext>
  )
}
