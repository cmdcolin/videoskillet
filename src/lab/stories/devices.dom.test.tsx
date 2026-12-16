import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { MixerDesk } from './mixerDesk'

afterEach(cleanup)

describe('the help buttons', () => {
  test('open a note, and close it on Escape or a press elsewhere', () => {
    render(
      <MixerDesk
        amount={0.5}
        setAmount={vi.fn()}
        gain={1}
        onSlam={undefined}
      />,
    )
    const [first] = screen.getAllByRole('button', {
      name: 'What is the vision mixer?',
    })
    fireEvent.click(first!)
    expect(screen.getAllByRole('note')).toHaveLength(1)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryAllByRole('note')).toHaveLength(0)
    fireEvent.click(first!)
    fireEvent.pointerDown(document.body)
    expect(screen.queryAllByRole('note')).toHaveLength(0)
  })
})
