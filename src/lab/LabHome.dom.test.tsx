import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { LabHome } from './LabHome'
import { STORIES } from './stories'
import { tileHash, TILES } from './tiles'

import { existsSync } from 'node:fs'

const watched: { see: (on: boolean) => void; margin?: string }[] = []
let asked: string[] = []
// The clips that started, in order.
let played: string[] = []

beforeEach(() => {
  watched.length = 0
  played = []
  asked = []
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    matches: asked.includes(media),
  }))
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(
        heard: (entries: { isIntersecting: boolean }[]) => void,
        { rootMargin }: { rootMargin?: string } = {},
      ) {
        watched.push({
          see: on => act(() => heard([{ isIntersecting: on }])),
          ...(rootMargin === undefined ? {} : { margin: rootMargin }),
        })
      }
      observe = vi.fn()
      disconnect = vi.fn()
    },
  )
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    played.push(this.src.split('/').at(-1)!)
    return Promise.resolve()
  })
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  location.hash = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('has a tile for every experiment, under its own name', () => {
  const byId = <T extends { id: string; name: string }>(list: readonly T[]) =>
    list
      .map(({ id, name }) => `${id} ${name}`)
      .toSorted((a, b) => a.localeCompare(b))
  expect(byId(TILES)).toEqual(byId(STORIES))
})

test.each(TILES.map(t => t.id))('has a picture for %s', id => {
  expect(existsSync(`public/lab/tiles/${id}.webp`)).toBe(true)
})

test('opens an experiment on the link its picture was recorded from', () => {
  render(<LabHome />)
  const torn = TILES.find(t => t.id === 'torn')!
  fireEvent.click(screen.getByRole('link', { name: /^Torn picture/ }))
  expect(location.hash).toBe(tileHash(torn))
})

test('leaves a click with a key held to the browser', () => {
  render(<LabHome />)
  fireEvent.click(screen.getByRole('link', { name: /^Torn picture/ }), {
    ctrlKey: true,
  })
  expect(location.hash).toBe('')
})

test('opens something at random', () => {
  render(<LabHome />)
  fireEvent.click(screen.getByRole('button', { name: 'Surprise me' }))
  expect(TILES.map(tileHash)).toContain(location.hash)
})

test('plays the front row on screen, and the rest under the mouse', () => {
  render(<LabHome />)
  for (const w of watched) w.see(true)
  expect(played).toHaveLength(4)
  fireEvent.pointerEnter(screen.getByRole('link', { name: /^VHS deck/ }), {
    pointerType: 'mouse',
  })
  expect(played.at(-1)).toBe('vhs.mp4')
})

test('plays the tiles crossing the middle of a phone', () => {
  asked = ['(pointer: coarse)']
  render(<LabHome />)
  expect(watched[7]?.margin).toBe('-35% 0px')
  watched[7]!.see(true)
  expect(played).toEqual([`${TILES[7]!.id}.mp4`])
})

test('holds still for a reader who asks for less motion', () => {
  asked = ['(prefers-reduced-motion: reduce)']
  render(<LabHome />)
  for (const w of watched) w.see(true)
  expect(played).toHaveLength(0)
})

test('gives a script the experiments and the way into one', () => {
  render(<LabHome />)
  expect(window.vfLab?.stories()).toHaveLength(TILES.length)
  act(() => window.vfLab?.apply('#story=vhs'))
  expect(location.hash).toBe('#story=vhs')
})
