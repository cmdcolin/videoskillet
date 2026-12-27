import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { asEngine, fakeEngine, storyProps } from '../fakeEngine'
import { flushParams } from '../hashParams'
import { labApi } from '../labApi'
import { AUTO_LOOP_MIX } from '../pinAuto'
import { PIN_PATCHES } from '../pinPatches'
import { SONG_BAR_PARTS, SONG_BARS, SONG_SCORE } from '../scores'
import { Session } from '../session'
import { STORIES } from './index'
import { PinmatrixPanel } from './pinmatrix'

import type { ModSlot } from '../../core/controls'

vi.mock('../techno', () => ({
  technoLoop: () => Promise.resolve('blob:techno'),
  breakbeatLoop: () => Promise.resolve('blob:break'),
  fastTechnoLoop: () => Promise.resolve('blob:fast'),
  songLoop: () => Promise.resolve('blob:song'),
  stepsLoop: () => Promise.resolve('blob:steps'),
  bassHit: () => Promise.resolve('blob:hit'),
}))

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  // A write to the address still queued would land in the next test.
  flushParams()
  location.hash = ''
  vi.restoreAllMocks()
})

const STORY = STORIES.find(s => s.id === 'pinmatrix')!

// The board on a session, as the lab page mounts it. `engine` is what a script
// reaches as `window.vf`.
const open = (hash = '#story=pinmatrix') => {
  location.hash = hash
  const engine = fakeEngine()
  const session = new Session()
  session.attach(asEngine(engine))
  session.open(STORY, 0)
  const props = {
    ...storyProps(engine),
    engine: session.editorFor(STORY),
    bay: session.bayFor(STORY.id),
  }
  render(<PinmatrixPanel {...props} />)
  return { engine, props, session }
}

const addPin = (source: string, knob: string) => {
  const pick = (label: string, name: string) => {
    const menu = screen.getByLabelText(label)
    const option = within(menu).getByRole<HTMLOptionElement>('option', { name })
    fireEvent.change(menu, { target: { value: option.value } })
  }
  pick('Source', source)
  pick('Knob', knob)
  fireEvent.click(screen.getByRole('button', { name: 'Add pin' }))
}

const pullOut = (source: string, knob: string) =>
  fireEvent.click(
    screen.getByRole('button', { name: `Pull ${source} out of ${knob}` }),
  )

// What the board says is running, after the colour loop's own walk.
const rows = () =>
  screen
    .getAllByRole('button', { name: /^Pull .* out of / })
    .map(b => b.getAttribute('aria-label')!.slice('Pull '.length))
    .filter(name => !name.endsWith('Loop delay'))

const nextFrame = () =>
  act(async () => {
    await new Promise(done => {
      requestAnimationFrame(() => requestAnimationFrame(done))
    })
  })

const routed = (engine: ReturnType<typeof fakeEngine>) =>
  engine
    .getModSlots()
    .filter(s => s.id % 1000 >= 20)
    .map(s => `${s.source}>${s.target}`)

// A script's write to the engine, once the address `open` set has settled: its
// `hashchange` arrives late and puts the link's pins back.
const scriptWrites = async (
  engine: ReturnType<typeof fakeEngine>,
  slots: ModSlot[],
) => {
  await nextFrame()
  engine.setModSlots(slots)
  await nextFrame()
}

describe('the pin matrix', () => {
  test('opens with three pins in over the colour loop', () => {
    const { engine } = open()
    expect(routed(engine)).toEqual([
      'walk>fbShiftX',
      'lorenz>fbRotateDeg',
      'trig>cfbGain',
    ])
    const c = engine.getControls()
    expect(c.cfbMix).toBeGreaterThan(0.5)
    expect(c.cfbMix * c.cfbGain).toBeLessThan(1)
    expect(rows()).toEqual([
      'Random walk out of Camera pan',
      'Chaos out of Camera turn',
      'Envelope out of Loop gain',
    ])
  })

  test('inserts a pin as a routing and pulls it out again', () => {
    const { engine } = open()
    addPin('Sample and hold', 'Scrambler')
    expect(routed(engine)).toContain('hold>scramble')
    expect(rows()).toContain('Sample and hold out of Scrambler')
    expect(screen.getByRole('button', { name: 'Add pin' })).toHaveProperty(
      'disabled',
      true,
    )
    pullOut('Sample and hold', 'Scrambler')
    expect(routed(engine)).not.toContain('hold>scramble')
    expect(rows()).not.toContain('Sample and hold out of Scrambler')
  })

  test('keeps the colour loop running after every pin is pulled', () => {
    const { engine } = open()
    fireEvent.click(screen.getByRole('button', { name: 'Pull all pins' }))
    expect(routed(engine)).toEqual([])
    expect(engine.getModSlots().length).toBeGreaterThan(0)
    expect(
      screen.getByRole('button', { name: 'Pull all pins' }),
    ).toHaveProperty('disabled', true)
  })

  test('opens the patch a link names', () => {
    const { engine } = open('#story=pinmatrix&pins=kick-scramble,env-gain')
    expect(routed(engine)).toEqual(['trig>cfbGain', 'hit>scramble'])
  })

  test('ignores a link with a hole it does not know', () => {
    const { engine } = open('#story=pinmatrix&pins=kick-nowhere')
    expect(routed(engine)).toHaveLength(3)
  })

  test('sets a row’s rate and every pin’s depth', () => {
    const { engine } = open()
    act(() => {
      fireEvent.change(screen.getByLabelText('Chaos rate'), {
        target: { value: '1.5' },
      })
    })
    const chaos = () =>
      engine.getModSlots().find(s => s.source === 'lorenz' && s.id % 1000 >= 20)
    expect(chaos()?.rateHz).toBe(1.5)
    const before = chaos()?.depth ?? 0
    act(() => {
      fireEvent.change(screen.getByLabelText('Depth'), {
        target: { value: '0.5' },
      })
    })
    expect(chaos()?.depth).toBeCloseTo(before / 2)
  })

  test('sets the depth of a patch that has no pins', () => {
    const { engine } = open()
    fireEvent.click(screen.getByRole('radio', { name: 'Burst' }))
    const tune = () => engine.getModSlots().find(s => s.source === 'note')
    const before = tune()?.depth ?? 0
    expect(before).toBeGreaterThan(0)
    act(() => {
      fireEvent.change(screen.getByLabelText('Depth'), {
        target: { value: '0.5' },
      })
    })
    expect(tune()?.depth).toBeCloseTo(before / 2)
  })

  test('strikes only the envelope’s pins', () => {
    const { engine } = open('#story=pinmatrix&pins=walk-camera,hold-field')
    const strike = screen.getByRole('button', { name: 'Strike' })
    expect(strike).toHaveProperty('disabled', true)
    addPin('Envelope', 'Loop gain')
    fireEvent.click(strike)
    const ids = engine.fireMod.mock.calls.map(([id]) => id)
    const envelope = engine.getModSlots().find(s => s.source === 'trig')
    expect(ids).toEqual([envelope?.id])
  })

  test('strikes a ring pin as it strikes an envelope pin', () => {
    const { engine } = open('#story=pinmatrix&pins=ring-tint')
    expect(routed(engine)).toEqual(['ring>tintDeg'])
    fireEvent.click(screen.getByRole('button', { name: 'Strike' }))
    const ring = engine.getModSlots().find(s => s.source === 'ring')
    expect(engine.fireMod.mock.calls.map(([id]) => id)).toEqual([ring?.id])
  })

  test('puts a patch’s rig on and takes it off with the next patch', () => {
    const { engine } = open()
    const board = { ...engine.getControls() }
    const patch = (name: string) => screen.getByRole('radio', { name })
    fireEvent.click(patch('Zebra'))
    expect(engine.getControls().cfbKey).toBeLessThan(0)
    expect(engine.getControls().scrambleMode).toBe(2)
    expect(labApi.pins!.describe().rig).toBe('zebra')
    expect(patch('Zebra').getAttribute('aria-checked')).toBe('true')
    act(() => labApi.pins!.toggle('kick-punch'))
    expect(engine.getControls().cfbKey).toBeLessThan(0)
    fireEvent.click(patch('Drift'))
    expect(engine.getControls()).toEqual(board)
    expect(labApi.pins!.describe().rig).toBeNull()
  })

  test('opens a link on the rig it names and pulls the rig with the pins', () => {
    const { engine } = open('#story=pinmatrix&pins=walk-camera&rig=zebra')
    expect(engine.getControls().cfbLines).toBe(4)
    fireEvent.click(screen.getByRole('button', { name: 'Pull all pins' }))
    expect(engine.getControls().cfbLines).toBe(2)
    expect(engine.getControls().cfbKey).toBe(0)
  })

  const TINT = {
    id: 1,
    target: 'tintDeg',
    source: 'sine',
    rateHz: 1,
    depth: 0.1,
    min: -180,
    max: 180,
  } as const

  test('shows a routing a script writes to the engine, and keeps it in', async () => {
    const { engine } = open()
    await scriptWrites(engine, [...engine.getModSlots(), TINT])
    expect(rows()).toContain('Sine LFO out of Tint')
    act(() => labApi.pins!.toggle('walk-tint'))
    expect(routed(engine)).toContain('walk>tintDeg')
    expect(engine.getModSlots()).toContainEqual(TINT)
    pullOut('Sine LFO', 'Tint')
    expect(engine.getModSlots()).not.toContainEqual(TINT)
    expect(routed(engine)).toContain('walk>tintDeg')
  })

  test('takes out the pins a script’s write leaves out', async () => {
    const { engine } = open()
    await scriptWrites(engine, [TINT])
    expect(rows()).toEqual(['Sine LFO out of Tint'])
    expect(labApi.pins!.describe().pins).toEqual([])
    act(() => labApi.pins!.toggle('hold-line'))
    expect(engine.getModSlots().map(s => s.target)).toEqual([
      'hDetuneHz',
      'tintDeg',
    ])
  })

  test('puts a patch in without the routings a script left', async () => {
    const { engine } = open()
    await scriptWrites(engine, [...engine.getModSlots(), TINT])
    fireEvent.click(screen.getByRole('radio', { name: 'Tearing' }))
    expect(engine.getModSlots()).not.toContainEqual(TINT)
  })

  test('hears a script in a covered tab, which gets no frames', () => {
    vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(0)
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const { engine } = open()
    engine.setModSlots([...engine.getModSlots(), TINT])
    act(() => {
      vi.advanceTimersByTime(250)
    })
    expect(rows()).toContain('Sine LFO out of Tint')
    vi.useRealTimers()
  })

  test('names a routing whose control does not exist', async () => {
    const { engine } = open()
    await scriptWrites(engine, [{ ...TINT, target: 'moon' as never }])
    expect(rows()).toEqual(['Sine LFO out of moon'])
  })

  test('moves each routing’s meter with its wave', async () => {
    const { engine } = open('#story=pinmatrix&pins=kick-punch')
    engine.readModLive = () => ({
      slots: engine.getModSlots(),
      values: engine.getModSlots().map(s => (s.source === 'hit' ? 0.75 : 0)),
    })
    await nextFrame()
    const row = screen
      .getByRole('button', { name: 'Pull Kick out of Punch in' })
      .closest('li')!
    expect(
      row
        .querySelector<HTMLElement>('[data-both]')!
        .style.getPropertyValue('--level'),
    ).toBe('0.750')
  })

  test('pulls one of a patch’s own routings and stops its boards there', () => {
    const { engine } = open()
    act(() => labApi.pins!.patch('burst'))
    expect(routed(engine)).toContain('note>fbRotateDeg')
    pullOut('Note', 'Camera turn')
    expect(routed(engine)).not.toContain('note>fbRotateDeg')
    const burst = () => screen.getByRole('radio', { name: 'Burst' })
    expect(burst().getAttribute('aria-checked')).toBe('false')
    act(() => labApi.pins!.patch('burst'))
    expect(routed(engine)).toContain('note>fbRotateDeg')
    expect(burst().getAttribute('aria-checked')).toBe('true')
  })

  test('plays the board for a script', () => {
    const { engine } = open()
    const pins = labApi.pins!
    expect(pins.describe().pins).toEqual([
      'walk-camera',
      'chaos-turn',
      'env-gain',
    ])
    act(() => pins.set(['hold-field', 'kick-scramble']))
    expect(routed(engine)).toEqual(['hold>vFreqHz', 'hit>scramble'])
    act(() => pins.toggle('hold-field'))
    expect(routed(engine)).toEqual(['hit>scramble'])
    act(() => pins.rate('walk', 99))
    expect(pins.describe().rates.walk).toBe(3)
    act(() => pins.depth(0.5))
    expect(pins.describe().depth).toBe(0.5)
    expect(() => pins.toggle('walk-moon')).toThrow(/walk-camera/)
    expect(() => pins.rate('kick', 1)).toThrow(/walk, hold, chaos, env/)
  })

  test('keeps two toggles in one tick', () => {
    const { engine } = open('#story=pinmatrix&pins=')
    act(() => {
      labApi.pins!.toggle('walk-tint')
      labApi.pins!.toggle('hold-line')
    })
    expect(routed(engine)).toEqual(['walk>tintDeg', 'hold>hDetuneHz'])
  })

  test('opens on the first patch and puts another in at a press', () => {
    const { engine } = open()
    const patch = (name: string) => screen.getByRole('radio', { name })
    expect(patch('Drift').getAttribute('aria-checked')).toBe('true')
    fireEvent.click(patch('Tearing'))
    expect(routed(engine)).toEqual(['lorenz>hvSagUs', 'hit>tbStickNs'])
    expect(patch('Tearing').getAttribute('aria-checked')).toBe('true')
    pullOut('Kick', 'Tape tear')
    expect(patch('Tearing').getAttribute('aria-checked')).toBe('false')
  })

  test('plays Burst on a sound machine, whatever faults the board’s rig has', () => {
    const { engine } = open()
    fireEvent.click(screen.getByRole('radio', { name: 'Burst' }))
    expect(engine.getControls()).toMatchObject({
      noiseIre: 1.2,
      dropoutRate: 0,
      hvSagUs: 0,
      abl: 0.5,
      fbLag: 0,
      fbComet: 0,
      crtBloom: DEFAULT_CONTROLS.crtBloom,
      crtSat: 1.15,
      fbGain: 0.95,
    })
  })

  test('picks a patch with a number key', () => {
    const { engine } = open()
    fireEvent.keyDown(window, { key: '6' })
    expect(
      screen
        .getByRole('radio', { name: 'Tearing' })
        .getAttribute('aria-checked'),
    ).toBe('true')
    expect(routed(engine)).toContain('hit>tbStickNs')
    fireEvent.keyDown(screen.getByLabelText('Depth'), { key: '1' })
    fireEvent.keyDown(window, { key: '1', ctrlKey: true })
    expect(routed(engine)).toContain('hit>tbStickNs')
    fireEvent.keyDown(window, { key: '1' })
    expect(routed(engine)).not.toContain('hit>tbStickNs')
  })

  test('blooms the camera loop to the tune under Burst', () => {
    const { engine } = open()
    fireEvent.keyDown(window, { key: '2' })
    expect(labApi.pins!.describe().rig).toBe('burst')
    expect(labApi.pins!.describe().pins).toEqual([])
    expect(engine.getControls().fbMix).toBeGreaterThan(0.9)
    expect(routed(engine)).toContain('note>fbRotateDeg')
    // A flip would strobe, and the trails would average it into grey.
    expect(routed(engine)).not.toContain('hit>invert')
  })

  test('gives Burst a board for every bar of the song', () => {
    const burst = PIN_PATCHES.find(p => p.slug === 'burst')!
    const bars = [burst, ...burst.scenes!].map(board => board.bars ?? 2)
    expect(bars.reduce((sum, n) => sum + n, 0)).toBe(SONG_BARS)
    // Every board with a kick in its bars punches in on it.
    let bar = burst.bars!
    for (const scene of burst.scenes!) {
      const kicked = SONG_BAR_PARTS[bar]!.kick.length > 0
      const punches = scene.mod!.some(
        slot => slot.source === 'hit' && slot.target === 'crtZoom',
      )
      expect(punches, scene.name).toBe(kicked)
      bar += scene.bars ?? 2
    }
  })

  test('moves Burst through its boards on the bars of the song', async () => {
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame'],
    })
    let time = 0
    vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockReturnValue(false)
    vi.spyOn(
      HTMLMediaElement.prototype,
      'currentTime',
      'get',
    ).mockImplementation(() => time)
    vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'set').mockReturnValue()
    const { engine } = open()
    Object.assign(engine.audioState, { strike: vi.fn() })
    const pins = () => labApi.pins!
    act(() => pins().patch('burst'))
    flushParams()
    await act(async () => {})
    expect(pins().describe().rig).toBe('burst')
    // Plays the loop on to a time a frame at a time.
    const playTo = (seconds: number) => {
      while (time < seconds) {
        time = Math.min(seconds, time + 0.05)
        act(() => {
          vi.advanceTimersByTime(20)
        })
      }
    }
    const bar = 16 * SONG_SCORE.stepSeconds
    playTo(2 * bar - 0.1)
    expect(pins().describe().scene).toBeNull()
    playTo(2 * bar + 0.05)
    expect(pins().describe().scene).toBe('Build 1')
    expect(routed(engine)).toContain('hit>crtZoom')
    playTo(3 * bar + 0.05)
    expect(pins().describe().scene).toBe('Build 2')
    playTo(6 * bar + 0.05)
    expect(pins().describe().scene).toBe('Grain')
    expect(engine.getControls().cfbKeyExt).toBe(1)
    expect(
      screen.getByRole('radio', { name: 'Burst' }).getAttribute('aria-checked'),
    ).toBe('true')
    playTo(12 * bar + 0.05)
    expect(pins().describe().scene).toBe('Tear')
    expect(routed(engine)).toContain('hit>decoderSkewUs')
    // A hand that changes the board stops the scenes.
    act(() => pins().toggle('walk-camera'))
    playTo(16 * bar + 0.05)
    expect(pins().describe().scene).toBe('Tear')
    vi.useRealTimers()
  })

  test('starts the song under Burst', () => {
    open('#story=pinmatrix&pins=')
    const play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue()
    act(() => labApi.pins!.patch('burst'))
    expect(play).toHaveBeenCalled()
    flushParams()
    expect(location.hash).toContain('sound=song')
  })

  test('starts the fast techno under a patch on the kick', () => {
    open('#story=pinmatrix&pins=')
    const play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue()
    fireEvent.click(screen.getByRole('radio', { name: 'Drift' }))
    expect(play).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('radio', { name: 'Overload' }))
    expect(play).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('radio', { name: 'Acid' }))
    expect(play).toHaveBeenCalledTimes(1)
  })

  test('puts a patch in for a script', () => {
    const { engine } = open()
    const pins = labApi.pins!
    expect(pins.patches().map(p => p.slug)).toContain('overload')
    act(() => pins.patch('ghosts'))
    expect(pins.describe().pins).toEqual([
      'walk-zoom',
      'chaos-turn',
      'kick-ghost',
    ])
    expect(routed(engine)).toContain('hit>ghostGain')
    expect(() => pins.patch('moon')).toThrow(/drift, burst, acid/)
  })

  test('names every patch pin after a hole on the board', () => {
    open()
    const pins = labApi.pins!
    for (const patch of pins.patches()) {
      act(() => pins.set(patch.pins))
      expect(pins.describe().pins.toSorted(), patch.slug).toEqual(
        patch.pins.toSorted(),
      )
    }
  })

  test('lets go of the script verbs when the board closes', () => {
    open()
    expect(labApi.pins).toBeDefined()
    cleanup()
    expect(labApi.pins).toBeUndefined()
  })

  test('turns the colour loop down while it plays itself', () => {
    const { engine } = open()
    const mix = engine.getControls().cfbMix
    act(() => labApi.pins!.auto(true))
    expect(engine.getControls().cfbMix).toBe(AUTO_LOOP_MIX)
    act(() => labApi.pins!.auto(false))
    expect(engine.getControls().cfbMix).toBe(mix)
  })

  test('plays a sound file dropped on the page', () => {
    location.hash = '#story=pinmatrix'
    const engine = fakeEngine()
    let take: ((file: File) => void) | null = null
    render(
      <PinmatrixPanel
        {...storyProps(engine)}
        onSoundFile={t => {
          take = t
          return () => {}
        }}
      />,
    )
    expect(take).not.toBeNull()
    act(() => take?.(new File(['x'], 'mine.wav', { type: 'audio/wav' })))
    expect(screen.getByRole('button', { name: 'mine.wav' })).toBeTruthy()
  })
})
