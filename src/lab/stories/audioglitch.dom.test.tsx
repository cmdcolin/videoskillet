import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { AudioglitchPanel } from './audioglitch'

vi.mock('../techno', () => ({
  technoLoop: () => Promise.resolve('blob:techno'),
  breakbeatLoop: () => Promise.resolve('blob:break'),
  bassHit: () => Promise.resolve('blob:hit'),
}))

vi.mock('../broadcast', () => ({
  ROOM: { dry: 1, reverb: 0 },
  useBroadcast: () => {},
}))

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const settle = () => act(() => Promise.resolve())

describe('the audio story', () => {
  test('silences the loop while the set is off and brings it back on', async () => {
    const engine = fakeEngine()
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    await settle()
    const playing = engine.audioState.setVolume.mock.lastCall?.[0]
    expect(playing).toBeGreaterThan(0)
    view.rerender(<AudioglitchPanel {...storyProps(engine, { on: false })} />)
    expect(engine.audioState.setVolume).toHaveBeenLastCalledWith(0)
    view.rerender(<AudioglitchPanel {...storyProps(engine)} />)
    expect(engine.audioState.setVolume).toHaveBeenLastCalledWith(playing)
  })
})
