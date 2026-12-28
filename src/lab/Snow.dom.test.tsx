import { fireEvent, render, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'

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

test.each([
  ['throws the sheet about', false, 1],
  ['holds the sheet still for reduced motion', true, 0],
])('%s', (_, matches, plays) => {
  const animate = vi.spyOn(Element.prototype, 'animate')
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    createImageData: (w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4),
    }),
    putImageData: () => {},
  } as unknown as GPUCanvasContext)
  vi.spyOn(window, 'matchMedia').mockReturnValue(
    Object.assign(new EventTarget(), { matches }) as MediaQueryList,
  )
  render(<Snow engine={null} />)
  expect(animate).toHaveBeenCalledTimes(plays)
  vi.restoreAllMocks()
})
