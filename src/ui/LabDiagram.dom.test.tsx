import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { DecoderDiagram } from './DecoderDiagram'
import styles from './Diagram.module.css'
import {
  ChyronBends,
  FeedContactBends,
  FeedPlugBends,
  LabDrawing,
  LabSwitch,
  SyncBends,
} from './LabDiagram'
import { RecordingDiagram } from './RecordingDiagram'

import type { Controls } from '../core/controls'
import type { Jolt, Jolts } from './LabDiagram'
import type { ReactNode } from 'react'

afterEach(cleanup)

const shakers = new Set<(jolt: Jolt) => void>()
const jolts: Jolts = shake => {
  shakers.add(shake)
  return () => {
    shakers.delete(shake)
  }
}
const showJolt = (peak: Partial<Controls>, frames: number) => {
  for (const shake of shakers) shake({ peak, frames, frameMs: 1000 / 60 })
}

function mount(drawing: ReactNode, start: Partial<Controls> = {}) {
  const writes: Controls[] = []
  render(
    <LabDrawing
      name={String(Math.random())}
      start={{ ...DEFAULT_CONTROLS, ...start }}
      jolts={jolts}
      onChange={c => writes.push(c)}
    >
      {drawing}
    </LabDrawing>,
  )
  return () => writes.at(-1)
}

describe('the chyron drawing on a lab page', () => {
  test('holds a data line high, then low, then lets it go', () => {
    const last = mount(<ChyronBends />, { cgMix: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'data bus controls' }))
    fireEvent.click(screen.getByRole('button', { name: 'hold ROM D3' }))
    expect(last()?.cgRomData).toBe(4)
    fireEvent.click(screen.getByRole('button', { name: 'ROM D3 held high' }))
    expect(last()?.cgRomData).toBe(-4)
    fireEvent.click(screen.getByRole('button', { name: 'ROM D3 held low' }))
    expect(last()?.cgRomData).toBe(0)
  })

  test('fades the generator up when a line is held behind its gate', () => {
    const last = mount(<ChyronBends />)
    fireEvent.click(screen.getByRole('button', { name: 'hold ROM A9' }))
    expect(last()?.cgRomAddr).toBe(10)
    expect(last()?.cgMix).toBeGreaterThan(0)
  })

  test('opens on the bus a story names, with its lines named by chip', () => {
    mount(<ChyronBends first="page bus" />, { cgMix: 1, cgPageAddr: 2 })
    expect(screen.getByText('page RAM address')).toBeDefined()
    expect(
      screen.getByRole('button', { name: 'page A1 held high' }),
    ).toBeDefined()
    expect(screen.queryByRole('button', { name: 'hold ROM A9' })).toBeNull()
  })

  test('holds a line pressed in the drawing and lets it go again', () => {
    const last = mount(<ChyronBends first="page bus" />, { cgMix: 1 })
    const line = screen.getByRole('button', { name: 'ROM A9' })
    fireEvent.click(line)
    expect(last()?.cgRomAddr).toBe(10)
    expect(line.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('font ROM address')).toBeDefined()
    fireEvent.keyDown(line, { key: 'Enter' })
    expect(last()?.cgRomAddr).toBe(0)
  })

  test('steps a data line in the drawing high, low, then free', () => {
    const last = mount(<ChyronBends />, { cgMix: 1 })
    const line = screen.getByRole('button', { name: 'ROM D3' })
    fireEvent.click(line)
    expect(last()?.cgRomData).toBe(4)
    fireEvent.click(line)
    expect(last()?.cgRomData).toBe(-4)
    fireEvent.click(line)
    expect(last()?.cgRomData).toBe(0)
  })

  test('crosses two address lines at the node between them', () => {
    const last = mount(<ChyronBends />, { cgMix: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'ROM A1–A2 crossing' }))
    expect(last()?.cgRomCross).toBe(2)
  })

  test('keeps a bus pressed when it is pressed again', () => {
    mount(<ChyronBends />)
    const bus = screen.getByRole('button', { name: 'address bus controls' })
    fireEvent.click(bus)
    fireEvent.click(bus)
    expect(bus.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'hold ROM A9' })).toBeDefined()
  })
})

describe('the feed plug drawing on a lab page', () => {
  test('backs a pin out of its springs and seats it again', () => {
    const last = mount(<FeedPlugBends />)
    const luma = screen.getByRole('slider', { name: 'luma pin' })
    fireEvent.keyDown(luma, { key: 'ArrowLeft' })
    expect(last()?.aChromaPin).toBeCloseTo(0.05)
    fireEvent.keyDown(screen.getByRole('slider', { name: 'chroma pin' }), {
      key: 'ArrowLeft',
    })
    expect(last()?.aChromaPin).toBeCloseTo(0.95 ** 3 - 1)
  })

  test('cubes the chroma pin, so half way in keeps an eighth of the contact', () => {
    const last = mount(<FeedPlugBends />, { aChromaPin: -0.875 })
    const chroma = screen.getByRole('slider', { name: 'chroma pin' })
    expect(chroma.getAttribute('aria-valuetext')).toBe('50% seated')
    fireEvent.keyDown(chroma, { key: 'ArrowRight' })
    expect(last()?.aChromaPin).toBeCloseTo(0.55 ** 3 - 1, 2)
  })

  test('names the station and the set at the ends of the chain', () => {
    mount(<FeedPlugBends />)
    expect(screen.getByText('station')).toBeDefined()
    expect(screen.getByText('to the set')).toBeDefined()
    expect(screen.queryByText('to the mixer')).toBeNull()
  })

  test('wires the lead as the mirror of its plug, and back', () => {
    const last = mount(<FeedPlugBends />)
    const mirror = screen.getByRole('button', {
      name: 'wire the lead as the mirror of its plug',
    })
    fireEvent.click(mirror)
    expect(last()?.aSeriesCapMHz).toBe(3)
    fireEvent.click(mirror)
    expect(last()?.aSeriesCapMHz).toBe(0)
  })

  test('leaves a pulled pin out when the seated one is pushed', () => {
    const last = mount(<FeedPlugBends />, { aChromaPin: 0.5 })
    fireEvent.keyDown(screen.getByRole('slider', { name: 'chroma pin' }), {
      key: 'ArrowRight',
    })
    expect(last()).toBeUndefined()
  })
})

describe('the RCA plug drawing on a lab page', () => {
  test('backs the plug out of its jack and seats it again', () => {
    const last = mount(<FeedContactBends />)
    const plug = screen.getByRole('slider', { name: 'plug looseness' })
    fireEvent.keyDown(plug, { key: 'ArrowLeft' })
    fireEvent.keyDown(plug, { key: 'ArrowLeft' })
    expect(last()?.aConnector).toBeCloseTo(0.1)
    fireEvent.keyDown(plug, { key: 'ArrowRight' })
    expect(last()?.aConnector).toBeCloseTo(0.05)
  })

  test('adds the shield to the bad contacts, then takes the pin off', () => {
    const last = mount(<FeedContactBends />, { aConnector: 0.4 })
    fireEvent.click(screen.getByRole('button', { name: 'shield good contact' }))
    expect(last()?.aConnectorMode).toBe(2)
    fireEvent.click(
      screen.getByRole('button', { name: 'centre pin bad contact' }),
    )
    expect(last()?.aConnectorMode).toBe(1)
  })

  test('draws the contact bands the plug drives, and no line plot', () => {
    mount(<FeedContactBends />, { aConnector: 0.5 })
    expect(screen.getByText('one frame, example')).toBeDefined()
    expect(screen.queryByText('one scan line')).toBeNull()
  })

  test('keeps the last bad contact when it is pressed', () => {
    const last = mount(<FeedContactBends />, { aConnectorMode: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'shield bad contact' }))
    expect(last()).toBeUndefined()
  })

  test('leaves the S-video pins to their own story', () => {
    mount(<FeedContactBends />)
    expect(screen.queryByRole('slider', { name: 'luma pin' })).toBeNull()
    cleanup()
    mount(<FeedPlugBends />)
    expect(screen.queryByRole('slider', { name: 'plug looseness' })).toBeNull()
  })
})

describe('the stage boxes on a lab drawing', () => {
  test('take a stage out of the path and put it back as it was', () => {
    const last = mount(<SyncBends />, { hDetuneHz: 40 })
    const osc = screen.getByRole('switch', { name: 'H osc' })
    expect(osc.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(osc)
    expect(last()?.hDetuneHz).toBe(DEFAULT_CONTROLS.hDetuneHz)
    expect(osc.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(osc)
    expect(last()?.hDetuneHz).toBe(40)
  })

  test('leave a stage at stock as a plain box that does nothing', () => {
    mount(<SyncBends />, { hDetuneHz: 40 })
    expect(screen.queryByRole('switch', { name: 'V osc' })).toBeNull()
  })

  test('light a switched-out stage again when its handle is dragged', () => {
    mount(<SyncBends />, { hDetuneHz: 40 })
    const osc = screen.getByRole('switch', { name: 'H osc' })
    fireEvent.click(osc)
    expect(osc.getAttribute('aria-checked')).toBe('false')
    fireEvent.keyDown(screen.getByRole('slider', { name: 'line oscillator' }), {
      key: 'ArrowRight',
    })
    expect(osc.getAttribute('aria-checked')).toBe('true')
  })

  test('keep a bus zoom open while a stage is switched out', () => {
    mount(<ChyronBends />, { cgMix: 1 })
    fireEvent.click(
      screen.getByRole('button', { name: 'address bus controls' }),
    )
    fireEvent.click(screen.getByRole('switch', { name: 'mix' }))
    expect(screen.getByRole('button', { name: 'hold ROM A9' })).toBeDefined()
  })

  test('leave the story setup out of the stage lamps', () => {
    render(
      <LabDrawing
        name={String(Math.random())}
        start={{ ...DEFAULT_CONTROLS, cgMix: 1, cgScale: 4 }}
        setup={['cgMix', 'cgFill', 'cgScale']}
        onChange={() => {}}
      >
        <ChyronBends />
      </LabDrawing>,
    )
    expect(screen.queryByRole('switch', { name: 'raster' })).toBeNull()
    expect(screen.queryByRole('switch', { name: 'mix' })).toBeNull()
    // The setup draws as a grey label, never in the accent of a live stage.
    expect(screen.getByText('raster').closest('text')!.classList).toContain(
      styles.name,
    )
  })

  test('draw no help line under the drawing', () => {
    mount(<SyncBends />, { hDetuneHz: 40 })
    fireEvent.click(screen.getByRole('switch', { name: 'H osc' }))
    expect(document.querySelector('[aria-expanded]')).toBeNull()
  })
})

describe('the decoder drawing', () => {
  test('keeps the bandwidth handle when the corner is past the plot', () => {
    const last = mount(<DecoderDiagram />, { demodMHz: 4 })
    const corner = screen.getByRole('slider', { name: 'chroma bandwidth' })
    fireEvent.keyDown(corner, { key: 'ArrowLeft' })
    expect(last()?.demodMHz).toBeCloseTo(3.9)
  })
})

describe('the sync drawing on a lab page', () => {
  test('retunes each oscillator from its own rail', () => {
    const last = mount(<SyncBends />, { vHold: 0.15 })
    const line = screen.getByRole('slider', { name: 'line oscillator' })
    fireEvent.keyDown(line, { key: 'ArrowRight' })
    expect(last()?.hDetuneHz).toBe(10)
    const field = screen.getByRole('slider', { name: 'field oscillator' })
    fireEvent.keyDown(field, { key: 'ArrowLeft' })
    expect(last()?.vFreqHz).toBeCloseTo(59.75)
  })

  test('stops the arrow keys at the end of a rail', () => {
    const last = mount(<SyncBends />, { hDetuneHz: 400 })
    const line = screen.getByRole('slider', { name: 'line oscillator' })
    fireEvent.keyDown(line, { key: 'ArrowRight' })
    expect(last()?.hDetuneHz).toBe(400)
  })

  test('brings a value set past a rail back toward it', () => {
    const last = mount(<SyncBends />, { hDetuneHz: 1000 })
    const line = screen.getByRole('slider', { name: 'line oscillator' })
    fireEvent.keyDown(line, { key: 'ArrowRight' })
    expect(last()?.hDetuneHz).toBe(1000)
    fireEvent.keyDown(line, { key: 'ArrowLeft' })
    expect(last()?.hDetuneHz).toBe(990)
  })
})

describe('the plot probes under a lab drawing', () => {
  const inside = (handle: Element, probe: Element) => {
    const at = (el: Element, name: string) => Number(el.getAttribute(name))
    const x = at(handle, 'cx')
    const y = at(handle, 'cy')
    return (
      x >= at(probe, 'x') &&
      x <= at(probe, 'x') + at(probe, 'width') &&
      y >= at(probe, 'y') &&
      y <= at(probe, 'y') + at(probe, 'height')
    )
  }

  test.each([['recording', <RecordingDiagram key="recording" />]])(
    'lie under every handle on their plot in the %s drawing',
    (_, drawing) => {
      mount(drawing)
      const probes = [...document.querySelectorAll('rect[class*="catch"]')]
      expect(probes.length).toBeGreaterThan(0)
      for (const handle of screen.getAllByRole('slider'))
        for (const probe of probes)
          expect(
            inside(handle, probe) &&
              Boolean(
                handle.compareDocumentPosition(probe) &
                Node.DOCUMENT_POSITION_FOLLOWING,
              ),
          ).toBe(false)
    },
  )
})

describe('the reset buttons under a lab drawing', () => {
  test('put a moved slider back where the story started it', () => {
    const writes: Controls[] = []
    const start = { ...DEFAULT_CONTROLS, vHold: 0.15, hDetuneHz: 40 }
    render(
      <LabDrawing
        name={String(Math.random())}
        start={start}
        resets={[{ label: 'line oscillator', keys: ['hDetuneHz'] }]}
        onChange={c => writes.push(c)}
      >
        <SyncBends />
      </LabDrawing>,
    )
    const reset = screen.getByRole('button', {
      name: 'Reset line oscillator',
    })
    expect(reset).toHaveProperty('disabled', true)
    fireEvent.keyDown(screen.getByRole('slider', { name: 'line oscillator' }), {
      key: 'ArrowRight',
    })
    expect(writes.at(-1)?.hDetuneHz).toBe(50)
    expect(reset).toHaveProperty('disabled', false)
    fireEvent.click(reset)
    expect(writes.at(-1)?.hDetuneHz).toBe(40)
    expect(reset).toHaveProperty('disabled', true)
  })

  test('free every line, then bend the same lines again', () => {
    const writes: Controls[] = []
    const start = { ...DEFAULT_CONTROLS, cgMix: 1, cgPageAddr: 2 }
    render(
      <LabDrawing
        name={String(Math.random())}
        start={start}
        resets={[
          {
            label: 'Free all lines',
            again: 'Bend again',
            keys: ['cgPageAddr', 'cgRomAddr'],
            to: { cgPageAddr: 0, cgRomAddr: 0 },
          },
        ]}
        onChange={c => writes.push(c)}
      >
        <ChyronBends first="address bus" />
      </LabDrawing>,
    )
    const free = screen.getByRole('button', { name: 'Free all lines' })
    expect(free).toHaveProperty('disabled', false)
    fireEvent.click(screen.getByRole('button', { name: 'hold ROM A9' }))
    fireEvent.click(free)
    expect(writes.at(-1)?.cgPageAddr).toBe(0)
    expect(writes.at(-1)?.cgRomAddr).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Bend again' }))
    expect(writes.at(-1)?.cgPageAddr).toBe(2)
    expect(writes.at(-1)?.cgRomAddr).toBe(10)
    expect(screen.getByRole('button', { name: 'Free all lines' })).toBeDefined()
  })
})

describe('a whack on a lab drawing', () => {
  const clock = () => {
    let now = 0
    const due: FrameRequestCallback[] = []
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) =>
      due.push(cb),
    )
    vi.stubGlobal('cancelAnimationFrame', () => {})
    return (ms: number) =>
      act(() => {
        now += ms
        for (const cb of due.splice(0)) cb(now)
      })
  }
  const line = () =>
    screen
      .getByRole('slider', { name: 'line oscillator' })
      .getAttribute('aria-valuetext')

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  test('draws the jolt and glides back without writing it', () => {
    const pass = clock()
    const last = mount(<SyncBends />, { hDetuneHz: 120 })
    act(() => showJolt({ hDetuneHz: 0 }, 60))
    expect(line()).toBe('0 Hz')
    pass(500)
    expect(line()).not.toBe('0 Hz')
    expect(line()).not.toBe('+120 Hz')
    pass(600)
    expect(line()).toBe('+120 Hz')
    expect(last()).toBeUndefined()
  })

  test('keeps the board under a switch pressed during the jolt', () => {
    clock()
    const last = mount(
      <LabSwitch
        name="field"
        options={[{ label: 'lock', patch: { vFreqHz: 60 } }]}
      />,
      { hDetuneHz: 120, vFreqHz: 61 },
    )
    act(() => showJolt({ hDetuneHz: 0 }, 60))
    fireEvent.click(screen.getByRole('radio', { name: 'lock' }))
    expect(last()).toMatchObject({ hDetuneHz: 120, vFreqHz: 60 })
  })
})
