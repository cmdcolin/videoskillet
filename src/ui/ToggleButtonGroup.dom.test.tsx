import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, test } from 'vitest'

import { ToggleButtonGroup } from './ToggleButtonGroup'

afterEach(cleanup)

function Held({ disabled = false }: { disabled?: boolean }) {
  const [value, setValue] = useState(0)
  return (
    <ToggleButtonGroup
      label="Mode"
      options={['Off', 'Low', 'High']}
      value={value}
      disabled={disabled}
      onChange={setValue}
    />
  )
}

const checked = () =>
  screen
    .getAllByRole('radio')
    .findIndex(r => r.getAttribute('aria-checked') === 'true')

test('gives the group one tab stop and arrow keys that pick', () => {
  render(<Held />)
  const radios = () => screen.getAllByRole('radio')
  expect(radios().map(r => r.tabIndex)).toEqual([0, -1, -1])
  fireEvent.keyDown(radios()[0]!, { key: 'ArrowRight' })
  expect(checked()).toBe(1)
  expect(radios().map(r => r.tabIndex)).toEqual([-1, 0, -1])
  expect(document.activeElement).toBe(radios()[1])
  fireEvent.keyDown(radios()[1]!, { key: 'End' })
  expect(checked()).toBe(2)
  fireEvent.keyDown(radios()[2]!, { key: 'ArrowUp' })
  expect(checked()).toBe(1)
})

test('ignores the arrow keys while disabled', () => {
  render(<Held disabled />)
  fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowRight' })
  expect(checked()).toBe(0)
})
