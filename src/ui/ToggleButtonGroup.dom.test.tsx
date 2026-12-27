import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, test } from 'vitest'

import { ToggleButton, ToggleButtonGroup } from './ToggleButtonGroup'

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

function Picker({ onOpen }: { onOpen: () => void }) {
  const [value, setValue] = useState(0)
  return (
    <ToggleButtonGroup
      label="Picture"
      options={['Station', 'Your file', 'Camera']}
      value={value}
      focusOnly={[1]}
      onChange={i => (i === 1 ? onOpen() : setValue(i))}
    />
  )
}

test('only focuses a focus-only option from the arrow keys', () => {
  let opened = 0
  render(<Picker onOpen={() => (opened += 1)} />)
  const radios = () => screen.getAllByRole('radio')
  radios()[0]!.focus()
  fireEvent.keyDown(radios()[0]!, { key: 'ArrowRight' })
  expect(opened).toBe(0)
  expect(checked()).toBe(0)
  expect(document.activeElement).toBe(radios()[1])
  fireEvent.keyDown(radios()[1]!, { key: 'ArrowRight' })
  expect(checked()).toBe(2)
  expect(document.activeElement).toBe(radios()[2])
  fireEvent.keyDown(radios()[2]!, { key: 'ArrowLeft' })
  expect(opened).toBe(0)
  fireEvent.click(radios()[1]!)
  expect(opened).toBe(1)
})

test('presses and releases a lone switch', () => {
  function Lone() {
    const [on, setOn] = useState(false)
    return (
      <ToggleButton label="Regulated supply" pressed={on} onChange={setOn} />
    )
  }
  render(<Lone />)
  const key = screen.getByRole('button', { name: 'Regulated supply' })
  expect(key.getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(key)
  expect(key.getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(key)
  expect(key.getAttribute('aria-pressed')).toBe('false')
})

test('shows the key for each option without adding it to the name', () => {
  render(
    <ToggleButtonGroup
      label="Loop"
      options={['Off', 'On']}
      keys={['Q', 'E']}
      value={0}
      onChange={() => {}}
    />,
  )
  const on = screen.getByRole('radio', { name: 'On' })
  expect(on.getAttribute('aria-keyshortcuts')).toBe('E')
  expect(on.textContent).toBe('OnE')
})
