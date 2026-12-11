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

it('says how to fade a preset in', () => {
  const { getByText } = strip(false)
  expect(getByText(/to fade it in/)).toBeTruthy()
})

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

it('switches between pictures and names', () => {
  const onNames = vi.fn()
  strip(false, onNames)
  const pictures = screen.getByRole('radio', { name: 'pictures' })
  const names = screen.getByRole('radio', { name: 'names' })
  expect(pictures.getAttribute('aria-checked')).toBe('true')
  expect(names.getAttribute('aria-checked')).toBe('false')
  fireEvent.click(names)
  expect(onNames).toHaveBeenCalledWith(true)
})
