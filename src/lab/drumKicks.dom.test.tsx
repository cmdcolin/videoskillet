import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

import { useDrumMachine } from './drumMachine'
import { asEngine, fakeEngine } from './fakeEngine'

vi.mock('./techno', () => ({
  technoLoop: () => Promise.resolve('blob:techno'),
  breakbeatLoop: () => Promise.resolve('blob:break'),
  fastTechnoLoop: () => Promise.resolve('blob:fast'),
  songLoop: () => Promise.resolve('blob:song'),
  stepsLoop: () => Promise.resolve('blob:steps'),
  bassHit: () => Promise.resolve('blob:hit'),
}))

afterEach(cleanup)

test('a kick punches the picture in, and leaves it be with the effect turned off', async () => {
  const engine = fakeEngine()
  const { result, rerender } = renderHook(
    ({ plain }) => useDrumMachine(asEngine(engine), 1, plain),
    { initialProps: { plain: false } },
  )
  const heard = vi.fn<() => void>()
  const kick = async (times: number) => {
    engine.audioState.hit = 0
    const stop = result.current.onKick(heard)
    engine.audioState.hit = 1
    await waitFor(() => expect(heard).toHaveBeenCalledTimes(times))
    stop()
  }
  await kick(1)
  expect(engine.playShot).toHaveBeenCalledTimes(1)
  rerender({ plain: true })
  await kick(2)
  expect(engine.playShot).toHaveBeenCalledTimes(1)
})
