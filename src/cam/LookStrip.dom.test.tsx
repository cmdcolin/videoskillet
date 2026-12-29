import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { SHELVES } from './looks'
import { LookStrip } from './LookStrip'

afterEach(cleanup)

const [shelf] = SHELVES
if (shelf === undefined) throw new Error('no shelves')

const strip = (
  names: boolean,
  onNames = vi.fn(),
  on?: Parameters<typeof LookStrip>[0]['on'],
  layers: Record<string, number> = {},
) =>
  render(
    <LookStrip
      shelves={SHELVES}
      shelf={shelf}
      faults={false}
      normal
      look={null}
      layers={layers}
      names={names}
      onNames={onNames}
      onShelf={() => {}}
      onFaults={() => {}}
      onRoll={() => {}}
      onNormal={() => {}}
      onPick={() => {}}
      onWeigh={() => {}}
      on={on}
    >
      {null}
    </LookStrip>,
  )

it('says how to turn a preset on and how to fade it', () => {
  const { getByText } = strip(false)
  expect(getByText(/to turn a preset on/)).toBeTruthy()
  expect(getByText(/to fade it/)).toBeTruthy()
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

it('randomizes from a button that says so', () => {
  strip(true)
  expect(screen.getByRole('button', { name: 'randomize' }).textContent).toBe(
    'randomize',
  )
})

it('says how much of a look is in on its picture', () => {
  const [name] = shelf.looks
  if (name === undefined) throw new Error('no looks')
  strip(false, vi.fn(), undefined, { [name]: 0.45 })
  expect(screen.getByText('45%')).toBeTruthy()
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

it('shows what is on, and takes one thing off', () => {
  const onOff = vi.fn()
  const items = [
    { kind: 'look', name: 'pictureSearch', label: 'picture search', weight: 1 },
    { kind: 'knobs', label: 'knobs' },
  ] as const
  strip(false, vi.fn(), { items, onGo: () => {}, onOff })
  fireEvent.click(screen.getByRole('button', { name: 'take knobs off' }))
  expect(onOff).toHaveBeenCalledWith(items[1])
})

it('leaves the row out while the look alone is on', () => {
  strip(false, vi.fn(), {
    items: [
      {
        kind: 'look',
        name: 'pictureSearch',
        label: 'picture search',
        weight: 1,
      },
    ],
    onGo: () => {},
    onOff: () => {},
  })
  expect(screen.queryByRole('list', { name: 'On the picture' })).toBeNull()
})

it('shows one thing that is not the look, such as moved knobs', () => {
  strip(false, vi.fn(), {
    items: [{ kind: 'knobs', label: 'knobs' }],
    onGo: () => {},
    onOff: () => {},
  })
  expect(screen.getByRole('button', { name: 'take knobs off' })).toBeTruthy()
})

it('marks a tab that holds a stacked look', () => {
  const other = SHELVES.find(s => s !== shelf)
  const name = other?.looks[0]
  if (other === undefined || name === undefined) throw new Error('no shelf')
  strip(false, vi.fn(), undefined, { [name]: 0.5 })
  expect(
    screen
      .getByRole('tab', { name: other.name })
      .getAttribute('aria-description'),
  ).toBe('has a preset in')
})
