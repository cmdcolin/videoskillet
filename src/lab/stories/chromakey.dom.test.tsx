import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { CreditsLine } from '../creditsLine'
import { deckBName, useDeckB } from '../deck'
import { asEngine, fakeEngine, storyProps } from '../fakeEngine'
import { WithDeckB } from '../testDeck'
import { ChromakeyPanel, ChromakeyStage } from './chromakey'
import { CLIPS } from './chromakeyClips'

import type { Cutter } from '../cutout'
import type { DeckB, DeckBSpec } from '../deck'

const playing = vi.hoisted(() => ({
  from: '' as unknown,
  cutter: null as Cutter | null,
}))
const cutting = vi.hoisted(() => ({
  opens: (): Promise<() => void> => Promise.resolve(() => {}),
}))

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
  SUFFIX: '.h264.mp4',
  useBackdrop: () => {},
  useForeground: (_engine: unknown, from: unknown, cutter: Cutter | null) => {
    playing.from = from
    playing.cutter = cutter
    return document.createElement('video')
  },
}))

vi.mock('../cutout', () => ({ cutOutPerson: () => cutting.opens() }))

const stream = { getTracks: () => [] }

let deck: DeckB | null = null
function Grab() {
  const here = useDeckB()
  useEffect(() => {
    deck = here
  })
  return null
}

const setB = (spec: DeckBSpec) => act(() => deck!.set(spec))

const onB = () => [deckBName(deck!.spec)]

const clipB = (name: string) =>
  setB({ kind: 'clip', clip: CLIPS.findIndex(c => c.label === name) })

const cameraB = () =>
  setB({
    kind: 'camera',
    stream: stream as unknown as MediaStream,
    cut: 'person',
  })

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('isSecureContext', true)
  vi.stubGlobal('navigator', {
    mediaDevices: { getUserMedia: () => Promise.resolve(stream) },
  })
})

afterEach(() => {
  cleanup()
  document.body.replaceChildren()
  history.replaceState(null, '', '#')
  cutting.opens = () => Promise.resolve(() => {})
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const opened = () => {
  const engine = fakeEngine()
  const credits = document.createElement('p')
  document.body.append(credits)
  render(
    <CreditsLine value={credits}>
      <WithDeckB engine={asEngine(engine)}>
        <Grab />
        <ChromakeyPanel {...storyProps(engine)} />
      </WithDeckB>
    </CreditsLine>,
  )
  return engine
}

const row = (name: string) => screen.getByRole('radiogroup', { name })

const pickIn = (name: string, option: string) =>
  fireEvent.click(within(row(name)).getByRole('radio', { name: option }))

const chosenIn = (name: string) =>
  within(row(name))
    .getAllByRole('radio')
    .filter(radio => radio.getAttribute('aria-checked') === 'true')
    .map(radio => radio.textContent)

const stamp = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Stamp' }))

const frames = (count: number) =>
  act(() => {
    vi.advanceTimersByTime(count * 17)
  })

const PATCHES = [
  'freeze frames',
  'torn freeze frames',
  'bent freeze frames',
  'dancer bends the nebula',
  'clean',
]

const pad = () => screen.queryByRole('slider', { name: 'Frame store' })

const smear = () => screen.queryByRole('button', { name: /Smear/ })

describe('the chroma key story', () => {
  test('opens on freeze frames: the store as the fill, a long odd hold and a border', () => {
    const engine = opened()
    const { scramble, bKeyFill, cfbHold, bKeyEdge, cfbMix } =
      engine.getControls()
    expect([scramble, bKeyFill, bKeyEdge, cfbMix]).toEqual([0, 2, 1, 0])
    expect(cfbHold).toBeGreaterThan(20)
    expect((cfbHold + 1) % 2).toBe(0)
    expect(chosenIn('Patch')).toEqual(['freeze frames'])
  })

  test.each(PATCHES)('marks %s, and only it, as the chosen patch', name => {
    opened()
    pickIn('Patch', name)
    expect(chosenIn('Patch')).toEqual([name])
  })

  test('every patch replaces the one before it', () => {
    const engine = opened()
    pickIn('Patch', 'bent freeze frames')
    const bent = engine.getControls()
    expect([bent.bKeyFill, bent.synthCvSrc, bent.cfbMix]).toEqual([2, 2, 0])
    expect(bent.bKeyFillMixA).toBeGreaterThan(0)
    expect(engine.getModSlots().map(m => m.target)).toEqual(['synthDelayUs'])
    pickIn('Patch', 'dancer bends the nebula')
    const driven = engine.getControls()
    expect([driven.cfbMix, driven.cfbReturn, driven.synthCvSrc]).toEqual([
      0, 0, 2,
    ])
    expect(engine.getModSlots().map(m => m.target)).toEqual(['synthDelayUs'])
    pickIn('Patch', 'torn freeze frames')
    expect(engine.getControls().synthCvSrc).toBe(0)
    expect(engine.getModSlots()).toEqual([])
    pickIn('Patch', 'clean')
    const clean = engine.getControls()
    expect([clean.synthDelayUs, clean.bKeyFill, clean.bKeyEdge]).toEqual([
      0, 0, 0,
    ])
  })

  test('no patch runs a loop over the store while the store is the fill', () => {
    const engine = opened()
    for (const name of PATCHES) {
      pickIn('Patch', name)
      const { bKeyFill, cfbMix } = engine.getControls()
      expect(bKeyFill >= 2 && cfbMix !== 0, name).toBe(false)
    }
  })

  test('a patch that fills from the store puts the keyer back on hue slice', () => {
    const engine = opened()
    pickIn('Patch', 'clean')
    pickIn('Keyer', 'inverted')
    pickIn('Patch', 'freeze frames')
    expect(engine.getControls().bKey).toBe(1)
  })

  test('inverting keeps the box names and lights the keyer lamp', () => {
    opened()
    const drawing = screen.getByRole('group', { name: 'chroma keyer' })
    const names = () =>
      [...drawing.querySelectorAll('text')].map(t => t.textContent)
    const boxes = ['delay', 'keyer', 'fill']
    const before = names().filter(n => boxes.includes(n))
    expect(drawing.querySelector('title')?.textContent).not.toBe('inverted')
    pickIn('Keyer', 'inverted')
    expect(names().filter(n => boxes.includes(n))).toEqual(before)
    expect(before).toHaveLength(3)
    expect(
      [...drawing.querySelectorAll('title')].map(t => t.textContent),
    ).toContain('inverted')
  })

  test('inverting the keyer over a store fill puts the nebula back as the fill', () => {
    const engine = opened()
    pickIn('Keyer', 'inverted')
    const { bKey, bKeyFill, cfbHold, cfbReturn, cfbMix } = engine.getControls()
    expect([bKey, bKeyFill, cfbHold, cfbReturn, cfbMix]).toEqual([
      -1, 0, 0, 0, 0,
    ])
    expect(engine.getModSlots()).toEqual([])
  })

  test('a patch retakes the backdrop, and a frozen fill keeps what it holds', () => {
    const engine = opened()
    engine.retakeFreeze.mockClear()
    pickIn('Patch', 'dancer bends the nebula')
    expect(engine.retakeFreeze).toHaveBeenCalledTimes(1)
    stamp()
    pickIn('Keyer', 'off')
    expect(engine.retakeFreeze).toHaveBeenCalledTimes(1)
  })

  test('the Patch line has no freeze chip, and Clear keeps its place but works only over a store fill', () => {
    opened()
    expect(
      within(row('Patch')).queryByRole('radio', { name: 'freeze' }),
    ).toBeNull()
    const clear = () =>
      screen.getByRole<HTMLButtonElement>('button', { name: 'Clear' })
    expect(clear().disabled).toBe(false)
    pickIn('Patch', 'clean')
    expect(clear().disabled).toBe(true)
    stamp()
    expect(clear().disabled).toBe(false)
  })

  test('Stamp never lights like a patch', () => {
    opened()
    const stampKey = () => screen.getByRole('button', { name: 'Stamp' })
    const className = stampKey().className
    stamp()
    frames(4)
    expect(stampKey().className).toBe(className)
    expect(stampKey().getAttribute('aria-pressed')).toBeNull()
  })

  test('your camera is cut by the person in it, on the external key input', async () => {
    const engine = opened()
    cameraB()
    await act(() => Promise.resolve())
    expect(chosenIn('Cut by')).toEqual(['person'])
    const person = engine.getControls()
    expect([person.bKeySource, person.bKeyClip]).toEqual([1, 0.6])
    expect(screen.getByText(/Loading the person cutout/)).toBeTruthy()
    pickIn('Cut by', 'colour')
    const colour = engine.getControls()
    expect([colour.bKeySource, colour.bKeyClip, colour.bKeySoft]).toEqual([
      0, 0.06, 0.05,
    ])
    pickIn('Cut by', 'person')
    clipB('dervish')
    expect(onB()).toEqual(['dervish'])
    const { bKeySource, bKeyHueDeg } = engine.getControls()
    expect([bKeySource, bKeyHueDeg]).toEqual([0, 252])
    expect(screen.queryByRole('radiogroup', { name: 'Cut by' })).toBeNull()
  })

  test('a cutout that fails to load says so under Cut by', async () => {
    cutting.opens = () => Promise.reject(new Error('no model'))
    opened()
    cameraB()
    await act(() => Promise.resolve())
    await act(() =>
      playing
        .cutter?.(
          document.createElement('video'),
          () => {},
          () => {},
        )
        .catch(() => {}),
    )
    expect(screen.getByText(/The person cutout did not load/)).toBeTruthy()
  })

  test('a new picture on deck B clears the ghosts of the last one', async () => {
    const engine = opened()
    expect(onB()).toEqual(['ice dance'])
    engine.retakeFreeze.mockClear()
    clipB('dervish')
    expect(engine.retakeFreeze).toHaveBeenCalledTimes(1)
    engine.retakeFreeze.mockClear()
    cameraB()
    await act(() => Promise.resolve())
    expect(engine.retakeFreeze).toHaveBeenCalledTimes(1)
  })

  test('your file plays on deck B, cut by the person in it', () => {
    vi.stubGlobal('URL', {
      createObjectURL: () => 'blob:mine',
      revokeObjectURL: () => {},
    })
    const engine = opened()
    setB({ kind: 'file', url: 'blob:mine', cut: 'person' })
    expect(onB()).toEqual(['your file'])
    expect(playing.from).toBe('blob:mine')
    expect(engine.getControls().bKeySource).toBe(1)
    expect(screen.queryByText(/Ice dancers from/)).toBeNull()
    clipB('dervish')
    expect(engine.getControls().bKeySource).toBe(0)
    expect(playing.from).toMatch(/dervish-green-screen/)
  })

  test('the delay handle slides the key off the picture, and its reset brings it back', () => {
    const engine = opened()
    const handle = screen.getByRole('slider', { name: 'key delay' })
    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    expect(engine.getControls().bKeyDelayUs).toBeCloseTo(0.2)
    fireEvent.click(screen.getByRole('button', { name: 'Reset delay' }))
    expect(engine.getControls().bKeyDelayUs).toBe(0)
  })

  test('Clear empties the store', () => {
    const engine = opened()
    engine.retakeFreeze.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(engine.retakeFreeze).toHaveBeenCalledTimes(1)
  })

  test('Stamp records for a few frames and freezes again', () => {
    const engine = opened()
    stamp()
    expect(engine.getControls().bKeyFill).toBe(2)
    expect(engine.getControls().cfbHold).toBe(0)
    frames(4)
    expect(engine.getControls().bKeyFill).toBe(3)
    expect(chosenIn('Patch')).toEqual([])
    expect(screen.getByRole('button', { name: 'Stamp' })).toBeTruthy()
  })

  test('Stamp from a patch with no store freezes the picture as it stands', () => {
    const engine = opened()
    pickIn('Patch', 'dancer bends the nebula')
    stamp()
    const { bKeyFill, cfbMix } = engine.getControls()
    expect([bKeyFill, cfbMix]).toEqual([3, 0])
    expect(engine.getModSlots()).toEqual([])
  })

  test('a patch picked straight after a stamp is not frozen over', () => {
    const engine = opened()
    stamp()
    pickIn('Patch', 'clean')
    frames(4)
    expect(engine.getControls().bKeyFill).toBe(0)
  })

  test('the store pad sets the hold and the hue turn, and the patch stays lit', () => {
    const engine = opened()
    const at = pad()!
    fireEvent.keyDown(at, { key: 'ArrowRight' })
    fireEvent.keyDown(at, { key: 'ArrowUp', shiftKey: true })
    const { cfbHold, bKeyFillHueDeg } = engine.getControls()
    expect([cfbHold, bKeyFillHueDeg]).toEqual([27, 30])
    expect(chosenIn('Patch')).toEqual(['freeze frames'])
    pickIn('Patch', 'bent freeze frames')
    fireEvent.keyDown(pad()!, { key: 'ArrowLeft' })
    expect(chosenIn('Patch')).toEqual(['bent freeze frames'])
  })

  test('the store pad and Smear show only while the store is the fill', () => {
    opened()
    expect([pad(), smear()]).not.toContain(null)
    pickIn('Patch', 'dancer bends the nebula')
    expect([pad(), smear()]).toEqual([null, null])
    stamp()
    expect(pad()).toBeNull()
    frames(4)
    expect(smear()).not.toBeNull()
  })

  test('Smear records every frame while held and leaves the board as it was', () => {
    const engine = opened()
    const before = engine.getControls()
    fireEvent.pointerDown(smear()!, { button: 0, pointerId: 1 })
    const [plan] = engine.startFault.mock.calls.at(-1)!
    expect(plan.peak).toMatchObject({ bKeyFill: 2, cfbHold: 0 })
    expect(plan.peak.bKeyFillFraming).toBe(1)
    expect(plan.held).toBe(true)
    expect(engine.getControls()).toEqual(before)
  })

  test('the clip credits go in the page credits', () => {
    const credits = document.createElement('p')
    document.body.append(credits)
    render(
      <CreditsLine value={credits}>
        <WithDeckB engine={asEngine(fakeEngine())}>
          <ChromakeyPanel {...storyProps(fakeEngine())} />
        </WithDeckB>
      </CreditsLine>,
    )
    expect(credits.textContent).toMatch(/Ice dancers from/)
    credits.remove()
  })

  test('deck B opens on the ice dancers and credits their clip', () => {
    opened()
    expect(onB()).toEqual(['ice dance'])
    expect(playing.from).toMatch(/ice-dance-green-screen\.h264\.mp4$/)
    expect(screen.getByText(/Ice dancers from/)).toBeTruthy()
  })

  test.each([
    ['flamenco', /flamenco-green-screen/, /Flamenco dancer from/],
    ['ice dance', /ice-dance-green-screen/, /Ice dancers from/],
    ['dervish', /dervish-green-screen/, /Whirling dervish from/],
    ['skater', /skater-green-screen/, /Figure skater from/],
  ])('picking %s plays and credits that clip', (name, file, credit) => {
    opened()
    clipB(name)
    expect(onB()).toEqual([name])
    expect(playing.from).toMatch(file)
    expect(screen.getByText(credit)).toBeTruthy()
  })
})

describe('the colour wheel', () => {
  const wheel = () => screen.getByRole('slider', { name: 'Colour to cut' })
  const reset = () =>
    screen.getByRole<HTMLButtonElement>('button', { name: 'Reset wheel' })
  const SPUN = ['cycle colours', 'full turn', 'rock', 'open and close']

  const press = (x: number, y: number) => {
    const el = wheel()
    el.setPointerCapture = () => {}
    el.getBoundingClientRect = () =>
      DOMRect.fromRect({ width: 200, height: 200 })
    fireEvent.pointerDown(el, { clientX: x, clientY: y, pointerId: 1 })
    fireEvent.pointerUp(el, { clientX: x, clientY: y, pointerId: 1 })
  }

  test('a press anywhere on it turns the key to that hue, and Reset brings it back', () => {
    const engine = opened()
    expect(reset().disabled).toBe(true)
    press(150, 100)
    expect(engine.getControls().bKeyHueDeg).toBe(0)
    press(100, 40)
    expect(engine.getControls().bKeyHueDeg).toBe(90)
    fireEvent.click(reset())
    expect(engine.getControls().bKeyHueDeg).toBe(252)
  })

  test('a press on the hub turns nothing', () => {
    const engine = opened()
    press(103, 98)
    expect(engine.getControls().bKeyHueDeg).toBe(252)
  })

  test('the arrow keys turn it past the top of the range', () => {
    const engine = opened()
    press(150, 100)
    fireEvent.keyDown(wheel(), { key: 'ArrowRight' })
    expect(engine.getControls().bKeyHueDeg).toBe(358)
  })

  test('turning it switches a keyer that is off back on', () => {
    const engine = opened()
    pickIn('Keyer', 'off')
    press(150, 100)
    expect(engine.getControls().bKey).toBe(1)
  })

  test.each(SPUN)('%s moves the wheel, and still puts it back', name => {
    const engine = opened()
    const before = engine.getControls()
    pickIn('Spin', name)
    frames(40)
    expect(engine.getControls()).not.toEqual(before)
    expect(chosenIn('Spin')).toEqual([name])
    expect(chosenIn('Patch')).toEqual(['freeze frames'])
    pickIn('Spin', 'still')
    frames(40)
    expect(engine.getControls()).toEqual(before)
  })

  test('cycling the colours keeps the key on the backing', () => {
    const engine = opened()
    pickIn('Spin', 'cycle colours')
    for (let i = 0; i < 12; i++) {
      frames(20)
      const { bHueDeg, bKeyHueDeg } = engine.getControls()
      expect((bKeyHueDeg - bHueDeg + 720) % 360).toBeCloseTo(252)
    }
  })

  test('a hand on the wheel stops the spin where the hand put it', () => {
    const engine = opened()
    pickIn('Spin', 'rock')
    frames(20)
    press(150, 100)
    frames(20)
    expect(chosenIn('Spin')).toEqual(['still'])
    expect(engine.getControls().bKeyHueDeg).toBe(0)
  })

  test('the width goes on under a turning wheel', () => {
    const engine = opened()
    pickIn('Spin', 'rock')
    fireEvent.change(screen.getByRole('slider', { name: 'Width' }), {
      target: { value: '70' },
    })
    frames(20)
    expect(chosenIn('Spin')).toEqual(['rock'])
    expect(engine.getControls().bKeyAcceptDeg).toBe(70)
  })

  test('on the kick starts a sound, then turns the colours once a kick and rests', () => {
    const play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue()
    const engine = opened()
    let frame = 2
    engine.frameNo = () => ++frame
    const before = engine.getControls()
    pickIn('Spin', 'on the kick')
    expect(play).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Stop the sound' })).toBeTruthy()
    frames(30)
    expect(engine.getControls()).toEqual(before)
    engine.audioState.hit = 1
    frames(1)
    const struck = engine.getControls()
    expect(struck.cfbHold).toBe(0)
    expect((struck.bKeyHueDeg - struck.bHueDeg + 720) % 360).toBeCloseTo(252)
    expect(struck.bHueDeg).toBeCloseTo(137.52)
    expect(engine.getModSlots().map(m => m.target)).toEqual(['crtZoom'])
    engine.audioState.hit = 0.5
    frames(20)
    expect(engine.getControls()).toEqual({
      ...struck,
      cfbHold: before.cfbHold,
    })
    engine.audioState.hit = 1
    frames(1)
    expect(engine.getControls().bHueDeg).not.toBeCloseTo(struck.bHueDeg)
    pickIn('Spin', 'still')
    expect(engine.getControls()).toEqual(before)
    expect(engine.getModSlots()).toEqual([])
    play.mockRestore()
  })

  test('leaving during a spin leaves the wheel at rest', () => {
    const engine = opened()
    pickIn('Spin', 'cycle colours')
    frames(40)
    cleanup()
    const { bHueDeg, bKeyHueDeg } = engine.getControls()
    expect([bHueDeg, bKeyHueDeg]).toEqual([0, 252])
  })

  test('it goes away while the person in the picture is the key', async () => {
    const engine = opened()
    pickIn('Spin', 'cycle colours')
    frames(40)
    cameraB()
    await act(() => Promise.resolve())
    frames(5)
    expect(screen.queryByRole('slider', { name: 'Colour to cut' })).toBeNull()
    expect(engine.getControls().bHueDeg).toBe(0)
  })
})

describe('dragging deck B', () => {
  test('moves B by the genlock phase, keeps it through a patch, and a double click brings it home', () => {
    const engine = fakeEngine()
    const credits = document.createElement('p')
    document.body.append(credits)
    render(
      <CreditsLine value={credits}>
        <WithDeckB engine={asEngine(engine)}>
          <Grab />
          <ChromakeyPanel {...storyProps(engine)} />
        </WithDeckB>
        <ChromakeyStage {...storyProps(engine)} />
      </CreditsLine>,
    )
    const stage = screen.getByLabelText('Drag the second picture')
    stage.setPointerCapture = () => {}
    stage.getBoundingClientRect = () =>
      DOMRect.fromRect({ width: 400, height: 300 })
    fireEvent.pointerDown(stage, { clientX: 200, clientY: 150, pointerId: 1 })
    fireEvent.pointerMove(stage, { clientX: 300, clientY: 90, pointerId: 1 })
    fireEvent.pointerUp(stage, { pointerId: 1 })
    expect(engine.getControls().bHPosUs).toBeCloseTo(52.66 / 4)
    expect(engine.getControls().bVPosLines).toBe(-96)
    pickIn('Patch', 'clean')
    expect(engine.getControls().bVPosLines).toBe(-96)
    fireEvent.doubleClick(stage)
    expect(engine.getControls().bHPosUs).toBe(0)
    expect(engine.getControls().bVPosLines).toBe(0)
    fireEvent.keyDown(stage, { key: 'ArrowRight' })
    expect(engine.getControls().bHPosUs).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: 'Reset position' }))
    expect(engine.getControls().bHPosUs).toBe(0)
  })
})
