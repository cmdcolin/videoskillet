import { fireEvent, render, waitFor } from '@testing-library/react'
import { expect, test } from 'vitest'

import { asEngine, fakeEngine } from './fakeEngine'
import { Snow } from './Snow'

test('covers the glass until the first frame, then fades and goes', async () => {
  let frames = 0
  const engine = asEngine({ ...fakeEngine(), frameNo: () => frames })
  const { container, rerender } = render(<Snow engine={null} />)
  const drawn = () => container.firstElementChild?.getAttribute('data-drawn')
  rerender(<Snow engine={engine} />)
  expect(drawn()).toBe('false')
  frames = 1
  await waitFor(() => expect(drawn()).toBe('true'))
  // jsdom has no AnimationEvent, so React listens for the prefixed name.
  fireEvent(
    container.firstElementChild!,
    new Event('webkitAnimationEnd', { bubbles: true }),
  )
  expect(container.firstElementChild).toBe(null)
})
