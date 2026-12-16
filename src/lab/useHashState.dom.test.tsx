import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'

import { slugCodec } from './hashParams'
import { useHashState } from './useHashState'

const BENDS = ['ring', 'sync', 'snap']

function Bend() {
  const [bend] = useHashState('bend', slugCodec(BENDS), 0)
  return <p>{BENDS[bend]}</p>
}

afterEach(() => {
  cleanup()
  location.hash = ''
})

const go = (hash: string) =>
  act(() => {
    history.replaceState(null, '', hash)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })

test('follows the hash when it changes under the page', () => {
  location.hash = '#story=enhancer&bend=sync'
  render(<Bend />)
  expect(screen.getByText('sync')).toBeTruthy()
  go('#story=enhancer&bend=snap')
  expect(screen.getByText('snap')).toBeTruthy()
  go('#story=enhancer')
  expect(screen.getByText('ring')).toBeTruthy()
})
