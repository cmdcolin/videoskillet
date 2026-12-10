import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { SHELVES } from './looks'
import { LookStrip } from './LookStrip'

afterEach(cleanup)

const [shelf] = SHELVES
if (shelf === undefined) throw new Error('no shelves')

const strip = (names: boolean, onNames = vi.fn()) =>
  render(
    <LookStrip
      shelves={SHELVES}
      shelf={shelf}
      faults={false}
      normal
      look={null}
      layers={{}}
      tweaked={false}
      names={names}
      onNames={onNames}
      onShelf={() => {}}
      onFaults={() => {}}
      onRoll={() => {}}
      onNormal={() => {}}
      onPick={() => {}}
      onWeigh={() => {}}
    >
      {null}
    </LookStrip>,
  )

it('shows a still for each look', () => {
  const { container } = strip(false)
  expect(container.querySelectorAll('img')).toHaveLength(shelf.looks.length + 1)
})

it('shows the looks as names alone, with no stills to load', () => {
  const { container } = strip(true)
  expect(container.querySelectorAll('img')).toHaveLength(0)
  expect(screen.getByRole('button', { name: 'normal' }).textContent).toBe(
    'normal',
  )
})

it('flips the names switch', () => {
  const onNames = vi.fn()
  strip(false, onNames)
  const button = screen.getByRole('button', { name: 'names only' })
  expect(button.getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(button)
  expect(onNames).toHaveBeenCalledWith(true)
})
