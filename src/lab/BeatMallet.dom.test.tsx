import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { BeatMallet } from './BeatMallet'
import { DrumsContext, useDrumMachine } from './drumMachine'
import { asEngine, fakeEngine } from './fakeEngine'
import { MoreContext } from './moreContext'
import { nextKickMs } from './nextKick'
import { FAST_SCORE, TECHNO_SCORE } from './scores'

vi.mock('./techno', () => ({
  technoLoop: () => Promise.resolve('blob:techno'),
  breakbeatLoop: () => Promise.resolve('blob:break'),
  fastTechnoLoop: () => Promise.resolve('blob:fast'),
  songLoop: () => Promise.resolve('blob:song'),
  stepsLoop: () => Promise.resolve('blob:steps'),
  bassHit: () => Promise.resolve('blob:hit'),
}))

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('the wait for the next kick', () => {
  test('is a beat in a steady loop, a frame after the kick and at the loop’s end', () => {
    expect(nextKickMs(TECHNO_SCORE, 0.01)).toBeCloseTo(450, 0)
    expect(nextKickMs(TECHNO_SCORE, 3.76)).toBeCloseTo(450, 0)
  })

  test('runs through a roll with no kick', () => {
    // The last kick of the fast loop is on step 4 of its fourth bar.
    expect(nextKickMs(FAST_SCORE, 3.25)).toBeCloseTo(1200, 0)
  })

  test('is unknown with no other kick', () => {
    expect(nextKickMs({ kick: [0], steps: 64, stepSeconds: 0.1 }, 0)).toBeNull()
  })
})

const open = (live = true) => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const engine = fakeEngine()
  const { result } = renderHook(() => useDrumMachine(asEngine(engine), 1))
  const land = vi.fn<(nextMs: number | null) => void>()
  const onBeat = vi.fn<(beat: boolean) => void>()
  const view = (beat: boolean) => (
    <MoreContext value={false}>
      <DrumsContext value={result.current}>
        <BeatMallet
          beat={beat}
          live={live}
          onBeat={onBeat}
          land={land}
          rest={() => {}}
        />
      </DrumsContext>
    </MoreContext>
  )
  const { rerender } = render(view(false))
  return { engine, result, land, onBeat, turnOn: () => rerender(view(true)) }
}

const kick = async (engine: ReturnType<typeof fakeEngine>) => {
  await act(() => new Promise(done => setTimeout(done, 50)))
  engine.audioState.hit = 1
}

test('starts a sound when the set is silent, and shows while it is on', () => {
  const { result, onBeat, turnOn } = open()
  const button = () =>
    screen.getByRole('button', { name: 'Hit the TV on the beat', hidden: true })
  expect(button().closest('[hidden]')).not.toBeNull()
  fireEvent.click(button())
  expect(result.current.playing).toBe(0)
  expect(onBeat).toHaveBeenCalledWith(true)
  turnOn()
  expect(button().closest('[hidden]')).toBeNull()
})

test('lands on a kick of the sound', async () => {
  const { engine, land, turnOn } = open()
  turnOn()
  await kick(engine)
  await waitFor(() => expect(land).toHaveBeenCalledTimes(1))
})

test('stays still with the set or the effect off', async () => {
  const { engine, land, turnOn } = open(false)
  turnOn()
  await kick(engine)
  await act(() => new Promise(done => setTimeout(done, 80)))
  expect(land).not.toHaveBeenCalled()
})
