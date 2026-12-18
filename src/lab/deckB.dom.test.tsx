import { act, cleanup, render } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

import { DeckBSource } from './deckB'
import { asEngine, fakeEngine } from './fakeEngine'

import type * as Broadcast from './broadcast'

vi.mock('./broadcast', async importOriginal => ({
  ...(await importOriginal<typeof Broadcast>()),
  useForeground: () => document.createElement('video'),
}))

vi.mock('./cutout', () => ({
  cutOutPerson: () => new Promise(() => {}),
}))

afterEach(cleanup)

test('a new cut leaves the camera running, and taking it off deck B stops it', () => {
  const stop = vi.fn()
  const stream = { getTracks: () => [{ stop }] } as unknown as MediaStream
  const engine = asEngine(fakeEngine())
  const shown = (cut: 'person' | 'colour' | null) => (
    <DeckBSource
      engine={engine}
      spec={cut === null ? null : { kind: 'camera', stream, cut }}
      onVideo={() => {}}
      onCutout={() => {}}
    />
  )
  const view = render(shown('person'))
  act(() => view.rerender(shown('colour')))
  expect(stop).not.toHaveBeenCalled()
  act(() => view.rerender(shown(null)))
  expect(stop).toHaveBeenCalledOnce()
})
