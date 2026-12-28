import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { forgetStories } from './hashParams'
import { LabHome } from './LabHome'
import { PAGES, singleHash, SINGLES } from './singles'
import { STORIES } from './stories'

import { existsSync } from 'node:fs'

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  forgetStories()
  location.hash = ''
  vi.restoreAllMocks()
})

const leave = (hash: string) => {
  const oldURL = new URL(hash, location.href).href
  history.replaceState(null, '', '#')
  window.dispatchEvent(
    new HashChangeEvent('hashchange', { oldURL, newURL: location.href }),
  )
}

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

test('opens a page as it was left, on the kind it was left on', () => {
  leave('#story=torn&tear=sliced&board=misfireRate:3')
  leave('#story=pirate&ears=0.1,0.2')
  render(<LabHome />)
  const to = (name: string) =>
    screen.getByRole('link', { name }).getAttribute('href')
  expect(to('Torn picture')).toBe(
    '#story=torn&tear=sliced&board=misfireRate%3A3',
  )
  expect(to('Bad reception')).toBe('#story=pirate&ears=0.1%2C0.2')
  fireEvent.click(screen.getByRole('link', { name: 'Bad reception' }))
  expect(location.hash).toContain('story=pirate')
})

test('keeps the reader’s own link, sound and steps on the way to a page', () => {
  leave('#story=torn&vurl=https://a.test/b.mp4&sound=steps&beat=8888-0-0-0')
  render(<LabHome />)
  fireEvent.click(screen.getByRole('link', { name: 'VHS deck' }))
  const params = new URLSearchParams(location.hash.slice(1))
  expect(params.get('story')).toBe('vhs')
  expect(params.get('vurl')).toBe('https://a.test/b.mp4')
  expect(params.get('sound')).toBe('steps')
  expect(params.get('beat')).toBe('8888-0-0-0')
})
