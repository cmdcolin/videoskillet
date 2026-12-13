import { cleanup, render, screen } from '@testing-library/react'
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
