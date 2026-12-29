import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { PanelSwitches } from './PanelSwitches'

import type { Ghosts } from './PanelSwitches'

afterEach(cleanup)

const ghostsButton = () => screen.getByTitle(/cut yourself out/)

const show = (ghosts: Partial<Ghosts>) => {
  const onToggle = vi.fn()
  render(
    <PanelSwitches
      open={null}
      inColumn={false}
      ghosts={{
        on: false,
        loading: false,
        disabled: false,
        onToggle,
        ...ghosts,
      }}
      onToggle={() => {}}
    />,
  )
  return onToggle
}

it('switches the person key from the picture', () => {
  const onToggle = show({})
  fireEvent.click(ghostsButton())
  expect(onToggle).toHaveBeenCalledOnce()
  expect(ghostsButton().textContent).toBe('copies')
  expect(ghostsButton().getAttribute('aria-pressed')).toBe('false')
})

it('says it is loading while the segmenter arrives, without going dim', () => {
  show({ loading: true })
  expect(ghostsButton().textContent).toBe('loading')
  expect(ghostsButton().hasAttribute('disabled')).toBe(false)
})

it('shows the key as on', () => {
  show({ on: true })
  expect(ghostsButton().getAttribute('aria-pressed')).toBe('true')
})
