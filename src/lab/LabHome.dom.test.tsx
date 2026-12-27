import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { LabHome } from './LabHome'
import { singleHash, SINGLES } from './singles'
import { onCodec, stackHash, STACKS } from './stacks'
import { STORIES } from './stories'

import { existsSync } from 'node:fs'

const LOOKS = [
  { name: 'Spicey', still: '/demos/spicey.webp', href: '/app/#preset=spicey' },
  { name: 'Skater in static', still: '/demos/skater.webp', href: '/app/#x' },
]
const home = (opensIn: 'app' | 'camera' = 'app') =>
  render(<LabHome gallery={{ opensIn, looks: LOOKS }} />)

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  location.hash = ''
  vi.restoreAllMocks()
})

test('lists every experiment, under its own name', () => {
  const named = STORIES.map(({ id, name }) => `${id} ${name}`)
  home()
  expect(
    window.vfLab?.stories().map(({ id, name }) => `${id} ${name}`),
  ).toEqual(named)
  for (const { name } of SINGLES)
    expect(
      screen.getByRole('link', { name: new RegExp(`^${name}`) }),
    ).toBeDefined()
})

test.each(STACKS)('has a picture for $name', ({ still }) => {
  expect(existsSync(`public/${still}`)).toBe(true)
})

const namesIn = (list: string) =>
  within(screen.getByRole('list', { name: list }))
    .getAllByRole('link')
    .map(a => a.textContent)

test('shows each look in the gallery once, apart from the lab’s own', () => {
  home()
  expect(namesIn('Lab presets')).toEqual(['Eaten tape', 'Skater in static'])
  expect(namesIn('Gallery presets')).toEqual(['Spicey'])
  expect(
    screen.getByRole('link', { name: 'Spicey' }).getAttribute('href'),
  ).toBe('/app/#preset=spicey')
})

test.each(['app', 'camera'] as const)(
  'says the gallery’s looks open in the %s',
  opensIn => {
    home(opensIn)
    expect(
      screen.getByRole('heading', {
        name: new RegExp(`open in the ${opensIn}$`),
      }),
    ).toBeDefined()
  },
)

test('goes down to the single circuits and leaves the address alone', () => {
  const scrolled = vi.fn()
  Element.prototype.scrollIntoView = scrolled
  home()
  fireEvent.click(screen.getByRole('button', { name: 'One circuit at a time' }))
  expect(scrolled).toHaveBeenCalledOnce()
  expect(document.activeElement?.textContent).toBe('One circuit at a time')
  expect(document.activeElement?.tagName).toBe('H2')
  expect(location.hash).toBe('')
})

test('opens a preset of the lab’s on the page with its joysticks', () => {
  home()
  fireEvent.click(screen.getByRole('link', { name: 'Eaten tape' }))
  expect(location.hash).toBe(stackHash(STACKS[0]!))
})

test('opens a single circuit on a clip that suits it', () => {
  home()
  const torn = SINGLES.find(s => s.id === 'torn')!
  fireEvent.click(screen.getByRole('link', { name: /^Torn picture/ }))
  expect(location.hash).toBe(singleHash(torn))
})

test('leaves a click with a key held to the browser', () => {
  home()
  fireEvent.click(screen.getByRole('link', { name: 'Eaten tape' }), {
    ctrlKey: true,
  })
  expect(location.hash).toBe('')
})

test('stacks something at random', () => {
  home()
  fireEvent.click(screen.getByRole('button', { name: 'Surprise me' }))
  const link = new URLSearchParams(location.hash.slice(1))
  expect(link.get('story')).toBe('stack')
  const on = onCodec.read(link.get('on') ?? '')
  expect(Object.keys(on ?? {}).length).toBeGreaterThanOrEqual(1)
})
