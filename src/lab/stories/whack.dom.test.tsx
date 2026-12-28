import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { fakeEngine, storyProps } from '../fakeEngine'
import { AudioglitchPanel } from './audioglitch'
import { DirtymixerPanel } from './dirtymixer'
import { EnhancerPanel } from './enhancer'
import { FeedbackPanel } from './feedback'
import { LoosecablePanel } from './loosecable'
import { PinchfontPanel } from './pinchfont'
import { ScramblerPanel } from './scrambler'
import { SlantrollPanel } from './slantroll'
import { VhsPanel } from './vhs'

import type { FakeEngine } from '../fakeEngine'
import type { StoryProps } from '../story'
import type { ComponentType } from 'react'

vi.mock('../techno', () => ({
  technoLoop: () => Promise.resolve('blob:techno'),
  breakbeatLoop: () => Promise.resolve('blob:break'),
  fastTechnoLoop: () => Promise.resolve('blob:fast'),
  songLoop: () => Promise.resolve('blob:song'),
  stepsLoop: () => Promise.resolve('blob:steps'),
  bassHit: () => Promise.resolve('blob:hit'),
}))

vi.mock('../broadcast', () => ({
  ROOM: { dry: 1, reverb: 0 },
  useBroadcast: () => {},
  useSecondPicture: () => {},
}))

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  cleanup()
  location.hash = ''
  location.hash = ''
  vi.restoreAllMocks()
})

const mount = (Panel: ComponentType<StoryProps>, engine: FakeEngine) => {
  const heard = new Set<(byKick: boolean) => void>()
  const view = render(
    <Panel
      {...storyProps(engine, {
        onWhack: listener => {
          heard.add(listener)
          return () => {
            heard.delete(listener)
          }
        },
      })}
    />,
  )
  return {
    ...view,
    whack: (byKick = false) => {
      for (const listener of heard) listener(byKick)
    },
  }
}

const lastPeak = (engine: FakeEngine) =>
  engine.startFault.mock.lastCall?.[0].peak ?? {}

describe('a whack on the set', () => {
  test.each([
    ['loose cable', LoosecablePanel, ['aChromaPin']],
    ['dirty mixer', DirtymixerPanel, ['aConnector', 'bConnector']],
    ['feedback', FeedbackPanel, ['fbRotateDeg', 'cfbDelayUs']],
    ['character generator', PinchfontPanel, ['cgRomSlip', 'cgRomLineSlip']],
    ['enhancer', EnhancerPanel, ['enhPeakQ', 'enhPeakBoost']],
    ['rolling picture', SlantrollPanel, ['hDetuneHz', 'vFreqHz']],
    ['VHS deck', VhsPanel, ['trackAmt', 'tbWowNs']],
  ] as const)('jolts the %s story and heals', (_name, Panel, keys) => {
    const engine = fakeEngine()
    const { whack } = mount(Panel, engine)
    const rest = engine.getControls()
    whack()
    const plan = engine.startFault.mock.lastCall?.[0]
    expect(Object.keys(plan?.peak ?? {})).toEqual(
      expect.arrayContaining([...keys]),
    )
    expect(plan?.cut).toBe(0)
    expect(plan?.frames).toBeGreaterThan(10)
    expect(engine.getControls()).toEqual(rest)
  })

  test('seats or pops the pin, or bounces the plug, of the picked lead', () => {
    const engine = fakeEngine()
    const { whack } = mount(LoosecablePanel, engine)
    const coin = vi.spyOn(Math, 'random').mockReturnValue(0.9)
    whack()
    expect(lastPeak(engine).aChromaPin).toBe(1)
    coin.mockReturnValue(0.1)
    whack()
    expect(lastPeak(engine).aChromaPin).toBe(0)
    coin.mockRestore()
    fireEvent.click(screen.getByRole('radio', { name: 'RCA plug' }))
    whack()
    expect(lastPeak(engine).aConnector).toBeGreaterThan(
      engine.getControls().aConnector,
    )
  })

  test('swings the camera into the feedback, with its loop down or up', () => {
    location.hash = '#loop=echoes'
    const engine = fakeEngine()
    const { whack } = mount(FeedbackPanel, engine)
    whack()
    const { fbMix, fbRotateDeg } = lastPeak(engine)
    expect(engine.getControls().fbMix).toBe(0)
    expect(fbMix).toBeGreaterThan(0.5)
    expect(Math.abs(fbRotateDeg ?? 0)).toBeGreaterThanOrEqual(6)
  })

  test('throws both oscillators further off their rates', () => {
    const engine = fakeEngine()
    const { whack } = mount(SlantrollPanel, engine)
    whack()
    const { hDetuneHz, vFreqHz } = lastPeak(engine)
    expect(Math.abs(hDetuneHz ?? 0)).toBeGreaterThanOrEqual(300)
    expect(
      Math.abs((vFreqHz ?? 60) - DEFAULT_CONTROLS.vFreqHz),
    ).toBeGreaterThan(2)
  })

  test('plays a kick into the audio patch', async () => {
    const engine = fakeEngine()
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play')
    const { whack } = mount(AudioglitchPanel, engine)
    await act(() => Promise.resolve())
    whack()
    expect(engine.audioState.routeMedia).toHaveBeenCalled()
    expect(play).toHaveBeenCalled()
  })

  test('ends the jolt when the story closes', () => {
    const engine = fakeEngine()
    const { whack, unmount } = mount(EnhancerPanel, engine)
    whack()
    unmount()
    expect(engine.startFault.mock.lastCall?.[0]).toMatchObject({
      peak: {},
      frames: 1,
    })
  })

  test('on a kick clears before the fast loop’s next one', () => {
    const engine = fakeEngine()
    const { whack } = mount(SlantrollPanel, engine)
    whack(true)
    expect(engine.startFault.mock.lastCall?.[0].frames).toBeLessThan(24)
  })

  test('on a kick plays no bass hit, which would be heard as another kick', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play')
    play.mockResolvedValue()
    const { whack } = mount(AudioglitchPanel, fakeEngine())
    whack()
    await waitFor(() => expect(play).toHaveBeenCalled())
    play.mockClear()
    whack(true)
    expect(play).not.toHaveBeenCalled()
    whack()
    expect(play).toHaveBeenCalledTimes(1)
  })

  test('on a kick holds the scrambler’s key, whose loss blacks the screen out', () => {
    const engine = fakeEngine()
    const { whack } = mount(ScramblerPanel, engine)
    whack()
    expect(lastPeak(engine)).toHaveProperty('decoderKeyKHz')
    whack(true)
    expect(lastPeak(engine)).not.toHaveProperty('decoderKeyKHz')
  })
})
