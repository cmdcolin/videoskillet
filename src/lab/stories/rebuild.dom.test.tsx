import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { ChyronBends } from '../../ui/LabDiagram'
import { DrumsContext, useDrumMachine } from '../drumMachine'
import { asEngine, fakeAudio, fakeEngine, storyProps } from '../fakeEngine'
import { DARK, switchOff } from '../power'
import { handOver } from '../useLabEngine'
import { AudioglitchPanel } from './audioglitch'
import { DrawingBench } from './DrawingBench'
import { EnhancerPanel } from './enhancer'
import { FeedbackPanel } from './feedback'
import { PinchfontPanel } from './pinchfont'

import type { Drums } from '../drumMachine'
import type { FakeEngine } from '../fakeEngine'
import type { ReactElement } from 'react'

let drums: Drums
function WithDrums({ engine }: { engine: FakeEngine }) {
  const own = useDrumMachine(asEngine(engine), 1)
  useEffect(() => {
    drums = own
  })
  return (
    <DrumsContext value={own}>
      <AudioglitchPanel {...storyProps(engine)} />
    </DrumsContext>
  )
}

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
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const settle = () => act(() => Promise.resolve())

const rebuilt = (dead: FakeEngine) => {
  const created = fakeEngine(dead.audioState)
  handOver(asEngine(created), asEngine(dead))
  return created
}

const START = { ...DEFAULT_CONTROLS, cgMix: 1 }

const bench = (engine: FakeEngine) => (
  <DrawingBench
    engine={asEngine(engine)}
    name="chyron"
    start={START}
    resets={[]}
  >
    <ChyronBends />
  </DrawingBench>
)

const holdD3 = () => {
  fireEvent.click(screen.getByRole('button', { name: 'data bus controls' }))
  fireEvent.click(screen.getByRole('button', { name: 'hold ROM D3' }))
}

const switchedOff = (engine: FakeEngine) => {
  vi.useFakeTimers({
    toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
  })
  switchOff(asEngine(engine))
  vi.advanceTimersByTime(3000)
  vi.useRealTimers()
}

describe('a GPU device rebuild under a story', () => {
  test('keeps a bend made on the drawing', () => {
    const first = fakeEngine()
    const view = render(bench(first))
    holdD3()
    expect(first.getControls().cgRomData).toBe(4)
    const second = rebuilt(first)
    view.rerender(bench(second))
    expect(second.getControls().cgRomData).toBe(4)
  })

  test('sends later bends to the new engine', () => {
    const first = fakeEngine()
    const view = render(bench(first))
    const second = rebuilt(first)
    view.rerender(bench(second))
    holdD3()
    expect(second.getControls().cgRomData).toBe(4)
  })

  const panels: [string, (engine: FakeEngine) => ReactElement][] = [
    ['a drawing', bench],
    ['the character generator', e => <PinchfontPanel {...storyProps(e)} />],
    ['the enhancer', e => <EnhancerPanel {...storyProps(e)} />],
    ['the feedback loop', e => <FeedbackPanel {...storyProps(e)} />],
    ['the audio patches', e => <AudioglitchPanel {...storyProps(e)} />],
  ]

  test.each(panels)(
    'leaves a set switched off under %s dark',
    async (_, panel) => {
      const first = fakeEngine()
      const view = render(panel(first))
      await settle()
      switchedOff(first)
      const second = rebuilt(first)
      view.rerender(panel(second))
      await settle()
      expect(second.getControls().vSize).toBeCloseTo(DARK.vSize)
      expect(second.getControls().crtCutoff).toBeCloseTo(DARK.crtCutoff)
    },
  )

  test('keeps the feedback loop’s wobbles', () => {
    location.hash = '#story=feedback&loop=colour'
    const first = fakeEngine()
    const view = render(<FeedbackPanel {...storyProps(first)} />)
    location.hash = ''
    expect(first.getModSlots()).not.toEqual([])
    const second = rebuilt(first)
    view.rerender(<FeedbackPanel {...storyProps(second)} />)
    expect(second.getModSlots()).toEqual(first.getModSlots())
  })

  test('keeps the drum loop playing on the same audio element', async () => {
    const audio = fakeAudio()
    const first = fakeEngine(audio)
    const view = render(<WithDrums engine={first} />)
    await settle()
    act(() => drums.toggleTrack(0))
    const pause = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => {})
    pause.mockClear()
    audio.routeMedia.mockClear()
    view.rerender(<WithDrums engine={rebuilt(first)} />)
    await settle()
    expect(pause).not.toHaveBeenCalled()
    expect(audio.releaseMedia).not.toHaveBeenCalled()
    expect(audio.routeMedia).not.toHaveBeenCalled()
    expect(drums.playing).toBe(0)
  })
})
