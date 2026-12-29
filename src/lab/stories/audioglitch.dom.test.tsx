import { act, cleanup, fireEvent, render, within } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../../core/controls'
import { heard as oldHeard, trips } from '../../core/signal/loosetape'
import { ModState } from '../../core/signal/modstate'
import { DeckBContext } from '../deck'
import { DrumsContext, MIC, OWN, SONG, useDrumMachine } from '../drumMachine'
import { asEngine, fakeEngine, storyProps } from '../fakeEngine'
import { MoreContext } from '../moreContext'
import { SONG_SCORE } from '../scores'
import { AudioglitchPanel } from './audioglitch'
import { STORIES } from './index'

import type { Drums } from '../drumMachine'
import type { FakeEngine } from '../fakeEngine'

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
}))

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  URL.revokeObjectURL = vi.fn()
  URL.createObjectURL = vi.fn(() => 'blob:own')
})

afterEach(() => {
  location.hash = ''
  cleanup()
  vi.restoreAllMocks()
})

let drums: Drums
function WithDrums({
  engine,
  props,
}: {
  engine: FakeEngine
  props?: Parameters<typeof storyProps>[1]
}) {
  const own = useDrumMachine(asEngine(engine), 1)
  useEffect(() => {
    drums = own
  })
  return (
    <DrumsContext value={own}>
      <AudioglitchPanel {...storyProps(engine, props)} />
    </DrumsContext>
  )
}

const settle = () => act(() => Promise.resolve())

describe('the audio story', () => {
  test('pulled tape lines its strips up between kicks', async () => {
    location.hash = '#story=audioglitch&patch=strips'
    const engine = fakeEngine()
    render(<AudioglitchPanel {...storyProps(engine)} />)
    await settle()
    expect(engine.getControls()).toMatchObject({
      looseOn: 1,
      looseSlip: 1,
      loosePull: 8,
      looseUnevenUs: 0,
    })
    expect(engine.getModSlots()).toMatchObject([
      { target: 'looseUnevenUs', source: 'hit' },
    ])
  })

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

  test('lights the Bass hit key with each kick', async () => {
    const engine = fakeEngine()
    const frames: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => {
      frames.push(cb)
      return frames.length
    })
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    await settle()
    const key = view.getByRole('button', { name: 'Bass hit' })
    fireEvent.click(key)
    engine.audioState.hit = 0.8
    act(() => frames.shift()?.(0))
    expect(key.style.getPropertyValue('--kick')).toBe('0.8')
    engine.audioState.hit = 1.4
    act(() => frames.shift()?.(0))
    expect(key.style.getPropertyValue('--kick')).toBe('1')
  })

  test('plays a Bass hit pressed before the kick has rendered', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play')
    const view = render(<AudioglitchPanel {...storyProps(fakeEngine())} />)
    fireEvent.click(view.getByRole('button', { name: 'Bass hit' }))
    expect(play).not.toHaveBeenCalled()
    await settle()
    expect(play).toHaveBeenCalledTimes(1)
  })

  test('a regulated supply takes the kick out of the scan circuits', () => {
    vi.useFakeTimers()
    location.hash = '#story=audioglitch&more=1'
    const engine = fakeEngine()
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    expect(engine.getModSlots().map(m => m.target)).toContain('audioLoad')
    const fix = view.getByRole('button', { name: 'Regulated supply' })
    fireEvent.click(fix)
    expect(fix.getAttribute('aria-pressed')).toBe('true')
    expect(engine.getControls()).toMatchObject({ audioSagUs: 0, audioRoll: 0 })
    expect(engine.getModSlots()).toEqual([])
    act(() => {
      vi.advanceTimersByTime(400)
    })
    expect(location.hash).toContain('fix=1')
    fireEvent.click(view.getByRole('radio', { name: 'deflection' }))
    expect(view.queryByRole('button', { name: 'Regulated supply' })).toBeNull()
    vi.useRealTimers()
  })

  test('starts with the supply regulated when the address says so', () => {
    location.hash = '#story=audioglitch&fix=1&more=1'
    const engine = fakeEngine()
    render(<AudioglitchPanel {...storyProps(engine)} />)
    expect(engine.getControls().audioSagUs).toBe(0)
    expect(engine.getModSlots()).toEqual([])
  })

  test('plays the reader\u2019s own file through the same lead, and pauses it', () => {
    location.hash = '#story=audioglitch&more=1'
    const engine = fakeEngine()
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play')
    const view = render(<WithDrums engine={engine} />)
    const input =
      view.container.querySelector<HTMLInputElement>('input[type=file]')!
    expect(input.accept).toBe('audio/*,video/*')
    const song = new File(['x'], 'song.mp3', { type: 'audio/mpeg' })
    fireEvent.change(input, { target: { files: [song] } })
    expect(drums.chosen).toBe(OWN)
    expect(drums.playing).toBe(OWN)
    expect(view.getByRole('button', { name: 'song.mp3' })).toBeTruthy()
    const routed = engine.audioState.routeMedia.mock.lastCall?.[0] ?? []
    const own = play.mock.contexts.at(-1) as HTMLMediaElement
    expect(routed).toContain(own)
    expect(own.loop).toBe(true)
    window.dispatchEvent(new Event('pagehide'))
    expect(location.hash).toContain('sound=own')
    expect(location.hash).not.toContain('song')
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause')
    pause.mockClear()
    act(() => drums.stop())
    expect(pause.mock.contexts).toContain(own)
    expect(drums.playing).toBeNull()
  })

  test('takes a sound file dropped on the page', () => {
    let take: ((file: File) => void) | null = null
    const view = render(
      <WithDrums
        engine={fakeEngine()}
        props={{
          onSoundFile: t => {
            take = t
            return () => {}
          },
        }}
      />,
    )
    act(() => take?.(new File(['x'], 'drop.wav', { type: 'audio/wav' })))
    expect(drums.playing).toBe(OWN)
    expect(view.getByRole('button', { name: 'drop.wav' })).toBeTruthy()
  })

  test('listens to the microphone and lets it go', async () => {
    const engine = fakeEngine()
    render(<WithDrums engine={engine} />)
    act(() => drums.toggleTrack(MIC))
    await settle()
    expect(engine.audioState.enableMic).toHaveBeenCalledTimes(1)
    expect(drums.playing).toBe(MIC)
    act(() => drums.toggleTrack(0))
    expect(engine.audioState.disconnect).toHaveBeenCalledTimes(1)
    expect(drums.playing).toBe(0)
  })
})

describe('the rows of patches', () => {
  const rows = (view: ReturnType<typeof render>) =>
    view.getAllByRole('radiogroup').map(row => ({
      label: row.getAttribute('aria-label'),
      names: within(row)
        .getAllByRole('radio')
        .map(radio => radio.textContent),
    }))
  const checked = (view: ReturnType<typeof render>) =>
    view
      .getAllByRole('radio', { checked: true })
      .map(radio => radio.textContent)

  test('put every patch under its part of the path', () => {
    location.hash = '#story=audioglitch'
    const view = render(<AudioglitchPanel {...storyProps(fakeEngine())} />)
    expect(rows(view).map(row => row.label)).toEqual([
      'Studio equipment',
      'Between the station and the TV',
      'Inside the TV',
    ])
    expect(rows(view).flatMap(row => row.names)).toHaveLength(19)
  })

  test('have one patch chosen between them, and none while it follows the song', () => {
    location.hash = '#story=audioglitch'
    const view = render(<AudioglitchPanel {...storyProps(fakeEngine())} />)
    expect(checked(view)).toEqual(['power supply'])
    fireEvent.click(view.getByRole('radio', { name: 'sticky tape' }))
    expect(checked(view)).toEqual(['sticky tape'])
    fireEvent.click(view.getByRole('button', { name: 'follow the song' }))
    expect(view.queryAllByRole('radio', { checked: true })).toEqual([])
  })
})

describe('the joysticks out front', () => {
  const joysticks = (view: ReturnType<typeof render>) =>
    view
      .getAllByRole('slider')
      .filter(pad => pad.getAttribute('aria-roledescription') === 'pad')
      .map(pad => [pad.getAttribute('aria-label'), pad.dataset.lit])

  test('three show, with the rest of the patches folded away', () => {
    location.hash = '#story=audioglitch'
    const view = render(
      <MoreContext value={false}>
        <AudioglitchPanel {...storyProps(fakeEngine())} />
      </MoreContext>,
    )
    expect(joysticks(view)).toEqual([
      ['power supply patch', 'true'],
      ['audio mixer patch', 'false'],
      ['loose tape patch', 'false'],
    ])
    expect(view.queryByRole('radio')).toBeNull()
  })

  test('grabbing one puts its patch on where the hand moved it', () => {
    location.hash = '#story=audioglitch'
    const engine = fakeEngine()
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    const mixer = view.getByRole('slider', { name: 'audio mixer patch' })
    const before = mixer.getAttribute('aria-valuetext')
    fireEvent.keyDown(mixer, { key: 'ArrowRight', shiftKey: true })
    expect(location.hash).toContain('patch=mixer')
    expect(engine.getControls().deskOn).toBe(1)
    expect(mixer.dataset.lit).toBe('true')
    expect(mixer.getAttribute('aria-valuetext')).not.toBe(before)
  })

  test('a patch picked by name adds its joystick, and only its own', () => {
    location.hash = '#story=audioglitch'
    const view = render(<AudioglitchPanel {...storyProps(fakeEngine())} />)
    fireEvent.click(view.getByRole('radio', { name: 'deflection' }))
    fireEvent.click(view.getByRole('radio', { name: 'colour loop' }))
    expect(joysticks(view)).toEqual([
      ['power supply patch', 'false'],
      ['audio mixer patch', 'false'],
      ['loose tape patch', 'false'],
      ['colour loop patch', 'true'],
    ])
  })
})

describe('the pad', () => {
  test('turns the amplifier draw across and the roll up on the supply', () => {
    location.hash = '#story=audioglitch&more=1'
    const engine = fakeEngine()
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    const pad = view.getByRole('slider', { name: 'power supply patch' })
    fireEvent.keyDown(pad, { key: 'ArrowRight', shiftKey: true })
    fireEvent.keyDown(pad, { key: 'ArrowUp' })
    const draw = () =>
      engine.getModSlots().find(m => m.target === 'audioLoad')?.depth
    expect(draw()).toBeCloseTo(0.8)
    expect(engine.getControls().audioRoll).toBe(10.5)
    fireEvent.click(
      view.getByRole('button', { name: 'Reset power supply patch' }),
    )
    expect(draw()).toBeCloseTo(0.7)
    expect(engine.getControls().audioRoll).toBe(10)
  })

  test('sets how hard the kick reaches the loop gain on the colour loop', () => {
    location.hash = '#story=audioglitch&patch=loop&more=1'
    const engine = fakeEngine()
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    const kick = () => engine.getModSlots().find(m => m.source === 'hit')
    expect(kick()).toMatchObject({ target: 'cfbGain', depth: 0.05 })
    const pad = view.getByRole('slider', { name: 'colour loop patch' })
    fireEvent.keyDown(pad, { key: 'ArrowRight', shiftKey: true })
    expect(kick()?.depth).toBeCloseTo(0.1)
    fireEvent.keyDown(pad, { key: 'ArrowDown' })
    expect(engine.getControls().cfbGain).toBeCloseTo(0.99)
  })

  test('sets how far the kick pulls the height down on the picture height', () => {
    location.hash = '#story=audioglitch&patch=height&more=1'
    const engine = fakeEngine()
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    const kick = () => engine.getModSlots().find(m => m.target === 'vSize')
    expect(kick()?.depth).toBeCloseTo(-0.2)
    const pad = view.getByRole('slider', { name: 'picture height patch' })
    fireEvent.keyDown(pad, { key: 'ArrowRight' })
    expect(kick()?.depth).toBeCloseTo(-0.205, 4)
    fireEvent.click(
      view.getByRole('button', { name: 'Reset picture height patch' }),
    )
    expect(kick()?.depth).toBeCloseTo(-0.2)
  })

  test('points a camera at the monitor on the camera loop', () => {
    location.hash = '#story=audioglitch&patch=camera&more=1'
    const engine = fakeEngine()
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    expect(engine.getControls().fbMix).toBeGreaterThan(0)
    fireEvent.click(view.getByRole('radio', { name: 'video cable' }))
    expect(engine.getControls()).toMatchObject({ fbMix: 0, syncSlicer: 0 })
    expect(engine.getModSlots().map(m => m.target)).toEqual([
      'audioIre',
      'hvSagUs',
    ])
  })

  test('sets how hard the kick floods the screen and the bass on the audio mixer', () => {
    location.hash = '#story=audioglitch&patch=mixer&pad=0.2,6&more=1'
    const engine = fakeEngine()
    render(<AudioglitchPanel {...storyProps(engine)} />)
    expect(engine.getControls()).toMatchObject({ deskOn: 1, deskBassDb: 6 })
    expect(engine.getModSlots()).toContainEqual(
      expect.objectContaining({
        target: 'deskFader',
        source: 'hit',
        depth: 0.2,
      }),
    )
  })

  test('throws a burst on the kick, and rests between', () => {
    location.hash = '#story=audioglitch&patch=burst&more=1'
    const engine = fakeEngine()
    render(<AudioglitchPanel {...storyProps(engine)} />)
    const kicked = () => engine.getModSlots().map(m => [m.target, m.source])
    expect(engine.getControls().burstLoop).toBe(0)
    expect(kicked()).toEqual([['burstLoop', 'hit']])
  })

  test('knocks the satellite receiver either way on the kick', () => {
    location.hash = '#story=audioglitch&patch=satellite&more=1'
    const engine = fakeEngine()
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    const kick = () => engine.getModSlots().find(m => m.source === 'hit')
    expect(engine.getControls()).toMatchObject({ dishOn: 1, dishOffMHz: 0.4 })
    expect(kick()).toMatchObject({ target: 'dishOffMHz', depth: 0.2 })
    const pad = view.getByRole('slider', { name: 'satellite link patch' })
    for (let n = 0; n < 4; n++)
      fireEvent.keyDown(pad, { key: 'ArrowLeft', shiftKey: true })
    expect(kick()?.depth).toBeLessThan(0)
    fireEvent.click(view.getByRole('radio', { name: 'colour burst' }))
    expect(engine.getControls().dishOn).toBe(0)
  })

  test('puts a station on an empty deck B for the A/B switch', () => {
    location.hash = '#story=audioglitch&patch=burst&more=1'
    const engine = fakeEngine()
    const set = vi.fn()
    const deck = { spec: null, set, video: null, cutout: 'loading' as const }
    const view = render(
      <DeckBContext value={deck}>
        <AudioglitchPanel {...storyProps(engine, { channel: 4 })} />
      </DeckBContext>,
    )
    expect(set).not.toHaveBeenCalled()
    fireEvent.click(view.getByRole('radio', { name: 'A/B switch' }))
    expect(set).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ kind: 'station', channel: 5 }),
    )
  })

  test('leaves deck B alone when it already holds a picture', () => {
    location.hash = '#story=audioglitch&patch=switch&more=1'
    const set = vi.fn()
    const spec = { kind: 'clip' as const, clip: 0 }
    const deck = { spec, set, video: null, cutout: 'loading' as const }
    render(
      <DeckBContext value={deck}>
        <AudioglitchPanel {...storyProps(fakeEngine())} />
      </DeckBContext>,
    )
    expect(set).not.toHaveBeenCalled()
  })

  test('goes back to rest when another patch is picked', () => {
    location.hash = '#story=audioglitch&patch=deflection&pad=0.8,0.1&more=1'
    const engine = fakeEngine()
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    const depths = () =>
      Object.fromEntries(engine.getModSlots().map(m => [m.target, m.depth]))
    expect(depths()).toMatchObject({ audioBendUs: 0.8, audioHueDeg: 0.1 })
    fireEvent.click(view.getByRole('radio', { name: 'subcarrier' }))
    expect(depths()).not.toHaveProperty('audioBendUs')
    expect(location.hash).not.toContain('pad=')
  })
})

describe('the patches that answer the backbeat', () => {
  const heard = (engine: FakeEngine) => {
    const fired = new Set(engine.fireMod.mock.calls.map(([id]) => id))
    return engine.getModSlots().filter(m => fired.has(m.id))
  }

  // Plays the lab's song over one note that `voice` strikes alone.
  const playTo = async (hash: string, voice: 'kick' | 'backbeat') => {
    location.hash = hash
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) =>
      frames.push(f),
    )
    vi.stubGlobal('cancelAnimationFrame', () => {})
    const engine = fakeEngine()
    render(<WithDrums engine={engine} />)
    await settle()
    const step = SONG_SCORE.stepSeconds
    const at = SONG_SCORE[voice].find(
      n =>
        !SONG_SCORE[voice === 'kick' ? 'backbeat' : 'kick'].includes(n) &&
        n > 0,
    )!
    let now = (at - 0.5) * step
    vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockReturnValue(false)
    vi.spyOn(
      HTMLMediaElement.prototype,
      'currentTime',
      'get',
    ).mockImplementation(() => now)
    act(() => drums.toggleTrack(SONG))
    const look = () =>
      act(() => {
        for (const f of frames.splice(0)) f(0)
      })
    look()
    look()
    engine.fireMod.mockClear()
    now = (at + 0.5) * step
    look()
    vi.unstubAllGlobals()
    return engine
  }

  test('bring up the old recording on the loose tape', async () => {
    const engine = await playTo('#patch=tape', 'backbeat')
    expect(heard(engine).map(m => m.target)).toEqual(['looseOld'])
  })

  test('spread and fray the wires on the tripped switch', async () => {
    const engine = await playTo('#patch=trip', 'backbeat')
    expect(heard(engine).map(m => m.target)).toEqual([
      'tripSlipNs',
      'tripNoiseIre',
      'tripReachIre',
    ])
  })

  // The kick's own reach has gone by the time a lone backbeat plays.
  test('throw the tripped switch with no kick beside them', async () => {
    const engine = await playTo('#patch=trip', 'backbeat')
    const { min, max, depth } = heard(engine).find(
      m => m.target === 'tripReachIre',
    )!
    expect(engine.getControls().tripReachIre).toBe(0)
    expect(Math.min(max, depth * (max - min))).toBe(85)
  })

  test('let the old recording go before the next one', async () => {
    const engine = await playTo('#patch=tape', 'backbeat')
    const [ghosts] = heard(engine)
    const bay = new ModState()
    bay.fire(ghosts!.id)
    const at = Array.from({ length: 60 }, () => {
      const [v] = bay.update([ghosts!], 0, 0)
      return v! * ghosts!.depth * (ghosts!.max - ghosts!.min)
    })
    expect(at[0]).toBeGreaterThan(ghosts!.max)
    // The song claps every 53 frames.
    expect(at.findIndex(v => !oldHeard(v))).toBeLessThan(40)
  })

  test('leave the kick to its own routings', async () => {
    const engine = await playTo('#patch=tape', 'kick')
    expect(engine.fireMod).not.toHaveBeenCalled()
  })

  test('hear nothing on a patch with no answer', async () => {
    const engine = await playTo('#patch=cable', 'backbeat')
    expect(engine.fireMod).not.toHaveBeenCalled()
  })

  test('rest with the tape still and the switch out of reach', () => {
    location.hash = '#patch=tape&more=1'
    const engine = fakeEngine()
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    expect(engine.getControls()).toMatchObject({
      looseOn: 1,
      loosePull: 0,
      looseOld: 0,
    })
    fireEvent.click(view.getByRole('radio', { name: 'tripped switch' }))
    expect(engine.getControls()).toMatchObject({ looseOn: 0, tripOn: 1 })
    expect(trips(engine.getControls().tripReachIre)).toBe(false)
  })
})

describe('wobble all the time', () => {
  const wobbleKey = (view: ReturnType<typeof render>) =>
    view.getByRole('button', { name: 'Wobble all the time' })

  test('runs the raw sound into the picture and leaves the kick on top', () => {
    location.hash = '#story=audioglitch&patch=deflection&more=1'
    const engine = fakeEngine()
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    const kicks = engine.getModSlots()
    expect(engine.getControls()).toMatchObject({ audioBendUs: 0 })
    fireEvent.click(wobbleKey(view))
    expect(engine.getControls()).toMatchObject({
      audioBendUs: 45,
      audioHueDeg: 140,
    })
    expect(engine.getModSlots()).toEqual(kicks)
    fireEvent.click(wobbleKey(view))
    expect(engine.getControls()).toMatchObject({
      audioBendUs: 0,
      audioHueDeg: 0,
    })
  })

  test('stays on for the next patch, and starts on when the address says so', () => {
    location.hash = '#story=audioglitch&patch=cable&wobble=1&more=1'
    const engine = fakeEngine()
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    expect(engine.getControls().audioIre).toBe(10)
    fireEvent.click(view.getByRole('radio', { name: 'colour loop' }))
    expect(wobbleKey(view).getAttribute('aria-pressed')).toBe('true')
    expect(engine.getControls()).toMatchObject({ audioIre: 0, audioLoad: 4 })
  })

  test('and the regulated supply take each other off', () => {
    location.hash = '#story=audioglitch&more=1'
    const engine = fakeEngine()
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    const fix = view.getByRole('button', { name: 'Regulated supply' })
    fireEvent.click(wobbleKey(view))
    fireEvent.click(fix)
    expect(wobbleKey(view).getAttribute('aria-pressed')).toBe('false')
    expect(engine.getControls().audioLoad).toBe(0)
    fireEvent.click(wobbleKey(view))
    expect(fix.getAttribute('aria-pressed')).toBe('false')
    expect(engine.getControls().audioLoad).toBe(2.5)
  })

  test('writes only controls the experiment owns, on every patch', () => {
    location.hash = '#story=audioglitch&wobble=1&more=1'
    const { owns } = STORIES.find(s => s.id === 'audioglitch')!
    const engine = fakeEngine()
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    const strays = new Set<string>()
    for (const patch of view.getAllByRole('radio')) {
      fireEvent.click(patch)
      const board = engine.getControls()
      for (const key of CONTROL_KEYS)
        if (
          board[key] !== DEFAULT_CONTROLS[key] &&
          !owns.some(o =>
            o.endsWith('*') ? key.startsWith(o.slice(0, -1)) : o === key,
          )
        )
          strays.add(key)
    }
    expect([...strays]).toEqual([])
  })
})

describe('the throws', () => {
  test('A pulls the colour crystal and S flips the polarity, held while the key is down', () => {
    const engine = fakeEngine()
    render(<AudioglitchPanel {...storyProps(engine)} />)
    const release = vi.fn()
    engine.startFault.mockImplementation(() => release)
    fireEvent.keyDown(window, { key: 'a' })
    expect(engine.startFault.mock.lastCall?.[0]).toMatchObject({
      peak: { burstLock: 0 },
      held: true,
    })
    fireEvent.keyDown(window, { key: 's' })
    expect(engine.startFault.mock.lastCall?.[0].peak).toEqual({ invert: 1 })
    expect(release).not.toHaveBeenCalled()
  })

  test('D records over the sync on the loose tape, and only there', () => {
    location.hash = '#story=audioglitch&patch=tape&more=1'
    const engine = fakeEngine()
    const view = render(<AudioglitchPanel {...storyProps(engine)} />)
    fireEvent.keyDown(window, { key: 'd' })
    expect(engine.startFault.mock.lastCall?.[0].peak).toMatchObject({
      looseRoll: 1,
    })
    fireEvent.keyUp(window, { key: 'd' })
    fireEvent.click(view.getByRole('radio', { name: 'tripped switch' }))
    fireEvent.keyDown(window, { key: 'd' })
    expect(engine.startFault.mock.lastCall?.[0].peak).toMatchObject({
      tripSelf: 1,
    })
    fireEvent.keyUp(window, { key: 'd' })
    engine.startFault.mockClear()
    fireEvent.click(view.getByRole('radio', { name: 'video cable' }))
    fireEvent.keyDown(window, { key: 'd' })
    expect(engine.startFault).not.toHaveBeenCalled()
  })

  test('moves the whole set from look to look with the song', async () => {
    location.hash = '#patch=song&more=1'
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) =>
      frames.push(f),
    )
    vi.stubGlobal('cancelAnimationFrame', () => {})
    const look = () =>
      act(() => {
        for (const f of frames.splice(0)) f(0)
      })
    const engine = fakeEngine()
    const view = render(<WithDrums engine={engine} />)
    await settle()
    expect(view.getAllByRole('slider').map(pad => pad.dataset.lit)).toEqual([
      'false',
      'false',
      'false',
    ])
    // The lab's Song opens on two bars with no kick, and its kick comes in on
    // the third.
    const bar = SONG_SCORE.stepSeconds * 16
    let at = 0
    vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockReturnValue(false)
    vi.spyOn(
      HTMLMediaElement.prototype,
      'currentTime',
      'get',
    ).mockImplementation(() => at)
    engine.audioState = Object.assign(engine.audioState, { strike: vi.fn() })
    act(() => drums.toggleTrack(SONG))
    at = 2.5 * bar
    look()
    look()
    const targets = () => engine.getModSlots().map(m => m.target)
    expect(targets()).toContain('hvSagUs')
    // The second drop runs for eight bars from the thirteenth.
    at = 12.5 * bar
    look()
    look()
    expect(targets()).toContain('fbMix')
    vi.unstubAllGlobals()
  })
})
