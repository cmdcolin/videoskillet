import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { fakeEngine, storyProps } from '../fakeEngine'
import { labApi } from '../labApi'
import { AUTO_LOOP_MIX } from '../pinAuto'
import { PinmatrixPanel } from './pinmatrix'

vi.mock('../techno', () => ({
  technoLoop: () => Promise.resolve('blob:techno'),
  breakbeatLoop: () => Promise.resolve('blob:break'),
  fastTechnoLoop: () => Promise.resolve('blob:fast'),
  stepsLoop: () => Promise.resolve('blob:steps'),
  bassHit: () => Promise.resolve('blob:hit'),
}))

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  location.hash = ''
  vi.restoreAllMocks()
})

const open = (hash = '#story=pinmatrix') => {
  location.hash = hash
  const engine = fakeEngine()
  const props = storyProps(engine)
  render(<PinmatrixPanel {...props} />)
  return { engine, props }
}

const hole = (name: string) => screen.getByRole('button', { name })

const routed = (engine: ReturnType<typeof fakeEngine>) =>
  engine
    .getModSlots()
    .filter(s => s.id >= 20)
    .map(s => `${s.source}>${s.target}`)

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
    expect(hole('Chaos into Camera turn').getAttribute('aria-pressed')).toBe(
      'true',
    )
    expect(hole('Chaos into Tint').getAttribute('aria-pressed')).toBe('false')
    expect(hole('Chaos into Camera pan').getAttribute('aria-pressed')).toBe(
      'false',
    )
  })

  test('inserts a pin as a routing and pulls it out again', () => {
    const { engine } = open()
    fireEvent.click(hole('Sample and hold into Scrambler'))
    expect(routed(engine)).toContain('hold>scramble')
    expect(
      hole('Sample and hold into Scrambler').getAttribute('aria-pressed'),
    ).toBe('true')
    fireEvent.click(hole('Sample and hold into Scrambler'))
    expect(routed(engine)).not.toContain('hold>scramble')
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
      engine.getModSlots().find(s => s.source === 'lorenz' && s.id >= 20)
    expect(chaos()?.rateHz).toBe(1.5)
    const before = chaos()?.depth ?? 0
    act(() => {
      fireEvent.change(screen.getByLabelText('Depth'), {
        target: { value: '0.5' },
      })
    })
    expect(chaos()?.depth).toBeCloseTo(before / 2)
  })

  test('strikes only the envelope’s pins', () => {
    const { engine } = open('#story=pinmatrix&pins=walk-camera,hold-field')
    const strike = screen.getByRole('button', { name: 'Strike' })
    expect(strike).toHaveProperty('disabled', true)
    fireEvent.click(hole('Envelope into Loop gain'))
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

  test('moves between holes with the arrow keys', () => {
    open()
    const start = hole('Random walk into Camera pan')
    expect(start.tabIndex).toBe(0)
    start.focus()
    fireEvent.keyDown(start, { key: 'ArrowDown' })
    const below = hole('Random walk into Camera turn')
    expect(document.activeElement).toBe(below)
    expect(below.tabIndex).toBe(0)
    expect(start.tabIndex).toBe(-1)
    fireEvent.keyDown(below, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(
      hole('Sample and hold into Camera turn'),
    )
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
    expect(routed(engine)).toEqual([
      'walk>fbShiftX',
      'hold>hDetuneHz',
      'hit>tbStickNs',
    ])
    expect(patch('Tearing').getAttribute('aria-checked')).toBe('true')
    fireEvent.click(hole('Kick into Tape tear'))
    expect(patch('Tearing').getAttribute('aria-checked')).toBe('false')
  })

  test('picks a patch with a number key', () => {
    const { engine } = open()
    fireEvent.keyDown(window, { key: '7' })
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

  test('plays tape and hold faults from the beat under Burst', () => {
    const { engine } = open()
    fireEvent.keyDown(window, { key: '2' })
    expect(labApi.pins!.describe().rig).toBe('burst')
    expect(engine.getControls().cfbMix).toBe(0)
    // Trails would average the negative frames into grey.
    expect(engine.getControls().fbMix).toBeLessThanOrEqual(0.1)
    expect(routed(engine)).toContain('hit>invert')
    expect(routed(engine)).toContain('hit>crtGamma')
    expect(routed(engine)).toContain('hit>tbStickNs')
    expect(routed(engine)).toContain('hit>vFreqHz')
    expect(routed(engine)).toContain('note>hvSagUs')
    expect(routed(engine)).not.toContain('hit>fbMix')
    // A pin on the line hold would smear rainbow rows through the trails.
    expect(routed(engine)).not.toContain('note>hDetuneHz')
    expect(routed(engine)).not.toContain('trig>hDetuneHz')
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
    fireEvent.click(screen.getByRole('radio', { name: 'Strobe' }))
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
    expect(() => pins.patch('moon')).toThrow(/drift, burst, strobe/)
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
