import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, test } from 'vitest'

import { ChoiceGroup } from './ChoiceGroup'

afterEach(cleanup)

test('marks the chosen option as checked and nothing as pressed', () => {
  render(
    <ChoiceGroup
      label="Lead"
      options={['RCA plug', 'S-video pin']}
      value={1}
      onChange={() => {}}
    />,
  )
  const [rca, svideo] = screen.getAllByRole('radio')
  expect(rca?.getAttribute('aria-checked')).toBe('false')
  expect(svideo?.getAttribute('aria-checked')).toBe('true')
  for (const radio of screen.getAllByRole('radio'))
    expect(radio.hasAttribute('aria-pressed')).toBe(false)
})

function Held({ start = 0 }: { start?: number }) {
  const [value, setValue] = useState(start)
  return (
    <ChoiceGroup
      label="Loop"
      options={['One', 'Two', 'Three']}
      value={value}
      onChange={setValue}
    />
  )
}

const checked = () =>
  screen
    .getAllByRole('radio')
    .findIndex(r => r.getAttribute('aria-checked') === 'true')

test('makes the checked option the one tab stop', () => {
  render(<Held start={1} />)
  expect(screen.getAllByRole('radio').map(r => r.tabIndex)).toEqual([-1, 0, -1])
})

test('moves the choice and focus with the arrow keys, Home and End', () => {
  render(<Held />)
  const group = screen.getByRole('radiogroup')
  const radios = () => screen.getAllByRole('radio')
  radios()[0]!.focus()
  fireEvent.keyDown(radios()[0]!, { key: 'ArrowRight' })
  expect(checked()).toBe(1)
  expect(document.activeElement).toBe(radios()[1])
  fireEvent.keyDown(group, { key: 'ArrowDown' })
  expect(checked()).toBe(2)
  fireEvent.keyDown(group, { key: 'ArrowRight' })
  expect(checked()).toBe(0)
  fireEvent.keyDown(group, { key: 'ArrowLeft' })
  expect(checked()).toBe(2)
  fireEvent.keyDown(group, { key: 'Home' })
  expect(checked()).toBe(0)
  expect(document.activeElement).toBe(radios()[0])
  fireEvent.keyDown(group, { key: 'End' })
  expect(checked()).toBe(2)
  expect(document.activeElement).toBe(radios()[2])
})
