import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { LabHome } from './LabHome'
import { PAGES, singleHash, SINGLES } from './singles'
import { STORIES } from './stories'

import { existsSync } from 'node:fs'

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  location.hash = ''
  vi.restoreAllMocks()
})

const named = (list: readonly { id: string; name: string }[]) =>
  list.map(({ id, name }) => `${id} ${name}`)

test('has a tile for every page, and tells a script of every experiment', () => {
  render(<LabHome />)
  expect(named(window.vfLab!.stories()).toSorted()).toEqual(
    named(STORIES).toSorted(),
  )
  expect(
    screen
      .getAllByRole('link')
      .map(a => a.textContent)
      .slice(0, PAGES.length),
  ).toEqual(PAGES.map(page => page.name))
})

test.each(PAGES)('has a picture for $name', ({ id }) => {
  expect(existsSync(`public/lab/stills/${id}.webp`)).toBe(true)
})

test('opens an experiment on a clip that suits it', () => {
  render(<LabHome />)
  const torn = SINGLES.find(s => s.id === 'torn')!
  fireEvent.click(screen.getByRole('link', { name: 'Torn picture' }))
  expect(location.hash).toBe(singleHash(torn))
})

test('leaves a click with a key held to the browser', () => {
  render(<LabHome />)
  fireEvent.click(screen.getByRole('link', { name: 'Torn picture' }), {
    ctrlKey: true,
  })
  expect(location.hash).toBe('')
})
