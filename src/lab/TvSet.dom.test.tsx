import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

// A media query is asked once per page, so each test loads the set afresh.
const setOn = async (phone: boolean, saved?: string) => {
  vi.resetModules()
  if (saved !== undefined) localStorage.setItem('lab-set', saved)
  vi.spyOn(window, 'matchMedia').mockImplementation(media =>
    Object.assign(new EventTarget(), {
      media,
      matches: phone,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
    }),
  )
  const { TvSet } = await import('./TvSet')
  const { container } = render(
    <TvSet bare={false} onPerch={() => {}}>
      picture
    </TvSet>,
  )
  return container.querySelector('[data-set]')?.getAttribute('data-set')
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

test('a phone starts with no cabinet, and a wider window with the plain one', async () => {
  expect(await setOn(true)).toBe('none')
  cleanup()
  expect(await setOn(false)).toBe('plain')
})

test('a cabinet the reader picked stays on a phone', async () => {
  expect(await setOn(true, 'walnut')).toBe('walnut')
})
