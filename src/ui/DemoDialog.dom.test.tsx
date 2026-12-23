import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, expect, test } from 'vitest'

import { STORIES } from '../lab/stories'
import { DemoDialog } from './DemoDialog'

// jsdom has no modal dialogs.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = () => {}
  HTMLDialogElement.prototype.close = () => {}
})

afterEach(cleanup)

test('links to the lab experiments behind the demos, under their own names', () => {
  render(<DemoDialog onOpen={() => {}} onClose={() => {}} />)
  const links = screen.getAllByRole<HTMLAnchorElement>('link', { hidden: true })
  expect(links.length).toBeGreaterThan(2)
  for (const link of links) {
    const id = new URL(link.href).hash.replace('#story=', '')
    expect(new URL(link.href).pathname).toMatch(/\/lab\/$/)
    expect(link.textContent).toBe(STORIES.find(s => s.id === id)?.name)
  }
})
