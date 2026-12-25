import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { LabHome } from './LabHome'
import { singleHash, SINGLES } from './singles'
import { onCodec, stackHash, STACKS } from './stacks'
import { STORIES } from './stories'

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

test('lists every experiment, under its own name', () => {
  const named = STORIES.map(({ id, name }) => `${id} ${name}`)
  render(<LabHome />)
  expect(
    window.vfLab?.stories().map(({ id, name }) => `${id} ${name}`),
  ).toEqual(named)
  for (const { name } of SINGLES)
    expect(
      screen.getByRole('link', { name: new RegExp(`^${name}`) }),
    ).toBeDefined()
})

test.each(STACKS.map(s => s.slug))('has a picture for %s', slug => {
  expect(existsSync(`public/lab/stacks/${slug}.webp`)).toBe(true)
})

test('says what a preset switches on, and opens it', () => {
  render(<LabHome />)
  const tile = screen.getByRole('link', { name: /^Ribbon spiral/ })
  expect(tile.textContent).toContain(
    'Chroma key, ghosts, camera loop, weak supply, magnet',
  )
  fireEvent.click(tile)
  expect(location.hash).toBe(stackHash(STACKS[0]!))
})

test('opens a single circuit on a clip that suits it', () => {
  render(<LabHome />)
  const torn = SINGLES.find(s => s.id === 'torn')!
  fireEvent.click(screen.getByRole('link', { name: /^Torn picture/ }))
  expect(location.hash).toBe(singleHash(torn))
})

test('leaves a click with a key held to the browser', () => {
  render(<LabHome />)
  fireEvent.click(screen.getByRole('link', { name: /^Ribbon spiral/ }), {
    ctrlKey: true,
  })
  expect(location.hash).toBe('')
})

test('stacks something at random', () => {
  render(<LabHome />)
  fireEvent.click(screen.getByRole('button', { name: 'Surprise me' }))
  const link = new URLSearchParams(location.hash.slice(1))
  expect(link.get('story')).toBe('stack')
  const on = onCodec.read(link.get('on') ?? '')
  expect(Object.keys(on ?? {}).length).toBeGreaterThanOrEqual(2)
})

test('plays the front row on screen, and the rest under the mouse', () => {
  render(<LabHome />)
  for (const w of watched) w.see(true)
  expect(played).toHaveLength(4)
  fireEvent.pointerEnter(screen.getByRole('link', { name: /^Split skirt/ }), {
    pointerType: 'mouse',
  })
  expect(played.at(-1)).toBe('split.mp4')
})

test('plays the tiles crossing the middle of a phone', () => {
  asked = ['(pointer: coarse)']
  render(<LabHome />)
  expect(watched[7]?.margin).toBe('-35% 0px')
  watched[7]!.see(true)
  expect(played).toEqual([`${STACKS[7]!.slug}.mp4`])
})

test('holds still for a reader who asks for less motion', () => {
  asked = ['(prefers-reduced-motion: reduce)']
  render(<LabHome />)
  for (const w of watched) w.see(true)
  expect(played).toHaveLength(0)
})
