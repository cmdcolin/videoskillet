import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { DecoderDiagram } from './DecoderDiagram'
import {
  ChyronBends,
  DeflectionBends,
  EnhancerBends,
  FeedContactBends,
  FeedPlugBends,
  GhostBends,
  LabDrawing,
  MixerLoopBends,
  RecordingBends,
  RfTuningBends,
  SyncBends,
  TrackingBends,
} from './LabDiagram'

import type { Controls } from '../core/controls'
import type { ReactNode } from 'react'

afterEach(cleanup)

function mount(drawing: ReactNode, start: Partial<Controls> = {}) {
  const writes: Controls[] = []
  render(
    <LabDrawing
      name={String(Math.random())}
      start={{ ...DEFAULT_CONTROLS, ...start }}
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
    fireEvent.click(screen.getByRole('button', { name: 'hold D3' }))
    expect(last()?.cgRomData).toBe(4)
    fireEvent.click(screen.getByRole('button', { name: 'D3 held high' }))
    expect(last()?.cgRomData).toBe(-4)
    fireEvent.click(screen.getByRole('button', { name: 'D3 held low' }))
    expect(last()?.cgRomData).toBe(0)
  })

  test('fades the generator up when a line is held behind its gate', () => {
    const last = mount(<ChyronBends />)
    fireEvent.click(screen.getByRole('button', { name: 'hold A9' }))
    expect(last()?.cgRomAddr).toBe(10)
    expect(last()?.cgMix).toBeGreaterThan(0)
  })

  test('keeps a bus open while the other boxes are pressed', () => {
    mount(<ChyronBends />)
    const bus = screen.getByRole('button', { name: 'address bus controls' })
    fireEvent.click(bus)
    fireEvent.click(screen.getByRole('button', { name: 'keyer controls' }))
    expect(screen.getByRole('button', { name: 'hold A9' })).toBeDefined()
  })

  test('keeps a bus pressed when it is pressed again', () => {
    mount(<ChyronBends />)
    const bus = screen.getByRole('button', { name: 'address bus controls' })
    fireEvent.click(bus)
    fireEvent.click(bus)
    expect(bus.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'hold A9' })).toBeDefined()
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
    expect(last()?.aChromaPin).toBeCloseTo(-0.05)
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

  test('keeps the pins drawn while the other boxes are pressed', () => {
    mount(<FeedPlugBends />)
    fireEvent.click(screen.getByRole('button', { name: 'plug controls' }))
    fireEvent.click(screen.getByRole('button', { name: 'flip controls' }))
    expect(screen.getByRole('slider', { name: 'luma pin' })).toBeDefined()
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

describe('the tuning drawing on a lab page', () => {
  test('slides the picture carrier along the IF curve both ways', () => {
    const last = mount(<RfTuningBends />)
    const handle = screen.getByRole('slider', { name: 'fine tuning' })
    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    expect(last()?.rfMistuneMHz).toBeCloseTo(0.05)
    fireEvent.keyDown(handle, { key: 'ArrowLeft' })
    fireEvent.keyDown(handle, { key: 'ArrowLeft' })
    expect(last()?.rfMistuneMHz).toBeCloseTo(-0.05)
  })

  test('slides the carrier with the up and down arrows too', () => {
    const last = mount(<RfTuningBends />)
    const handle = screen.getByRole('slider', { name: 'fine tuning' })
    fireEvent.keyDown(handle, { key: 'ArrowUp' })
    expect(last()?.rfMistuneMHz).toBeCloseTo(0.05)
  })

  test('says what a box does and draws no rows under it', () => {
    mount(<RfTuningBends />)
    expect(screen.queryAllByRole('slider')).toHaveLength(1)
  })
})

describe('the mixer loop drawing on a lab page', () => {
  test('keeps the hue dial when another box is opened', () => {
    mount(<MixerLoopBends />, { cfbMix: 0.6 })
    fireEvent.click(screen.getByRole('button', { name: 'keyer controls' }))
    expect(
      screen.getByRole('slider', { name: 'hue turn per lap' }),
    ).toBeDefined()
  })

  test('turns the hue of each lap with the dial', () => {
    const last = mount(<MixerLoopBends />, { cfbMix: 0.6 })
    const dial = screen.getByRole('slider', { name: 'hue turn per lap' })
    const degrees = () =>
      Number(
        /turns (\d+)°/.exec(dial.getAttribute('aria-valuetext') ?? '')?.[1],
      )
    expect(degrees()).toBe(13)
    fireEvent.keyDown(dial, { key: 'ArrowRight' })
    expect(last()?.cfbDelayUs).toBeGreaterThan(DEFAULT_CONTROLS.cfbDelayUs)
    expect(Math.abs(degrees() - 28)).toBeLessThanOrEqual(1)
    fireEvent.keyDown(dial, { key: 'ArrowUp' })
    fireEvent.keyDown(dial, { key: 'ArrowUp' })
    expect(degrees()).toBeLessThanOrEqual(3)
  })

  test('drags the resonance peak once the return has one', () => {
    const last = mount(<MixerLoopBends />, {
      cfbMix: 0.6,
      cfbFilterMHz: 2.6,
      cfbFilterBoost: 0.5,
    })
    const peak = screen.getByRole('slider', { name: 'loop resonance peak' })
    fireEvent.keyDown(peak, { key: 'ArrowUp' })
    expect(last()?.cfbFilterBoost).toBeGreaterThan(0.5)
  })

  test('keeps the peak handle when the boost is dragged down to nothing', () => {
    const last = mount(<MixerLoopBends />, {
      cfbMix: 0.6,
      cfbFilterMHz: 2.6,
      cfbFilterBoost: 0.05,
    })
    const peak = () =>
      screen.getByRole('slider', { name: 'loop resonance peak' })
    fireEvent.keyDown(peak(), { key: 'ArrowDown' })
    expect(last()?.cfbFilterBoost).toBe(0)
    fireEvent.keyDown(peak(), { key: 'ArrowUp' })
    expect(last()?.cfbFilterBoost).toBeGreaterThan(0)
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

describe('the ghost drawing on a lab page', () => {
  test('moves the echo later with one arrow and stronger with another', () => {
    const last = mount(<GhostBends />, { ghostDelayUs: 4, ghostGain: 0.5 })
    const echo = screen.getByRole('slider', { name: 'ghost echo' })
    fireEvent.keyDown(echo, { key: 'ArrowRight' })
    expect(last()?.ghostDelayUs).toBeCloseTo(4.05)
    fireEvent.keyDown(echo, { key: 'ArrowUp' })
    expect(last()?.ghostGain).toBeCloseTo(0.55)
  })

  test('raises the echo as far as the plot goes', () => {
    const last = mount(<GhostBends />, { ghostGain: 1.4 })
    const echo = screen.getByRole('slider', { name: 'ghost echo' })
    fireEvent.keyDown(echo, { key: 'ArrowDown' })
    expect(last()?.ghostGain).toBeCloseTo(1.35)
    fireEvent.keyDown(echo, { key: 'ArrowUp' })
    fireEvent.keyDown(echo, { key: 'ArrowUp' })
    expect(last()?.ghostGain).toBeCloseTo(1.4)
  })
})

describe('the tracking drawing on a lab page', () => {
  test('moves the band up and pushes the head further off', () => {
    const last = mount(<TrackingBends />, { trackAmt: 0.5, trackPos: 0.5 })
    const band = screen.getByRole('slider', { name: 'tracking band' })
    fireEvent.keyDown(band, { key: 'ArrowUp' })
    expect(last()?.trackPos).toBeCloseTo(0.48)
    fireEvent.keyDown(band, { key: 'ArrowRight' })
    expect(last()?.trackAmt).toBeCloseTo(0.55)
  })
})

describe('the deflection drawing on a lab page', () => {
  test('sets the sag and the limiter from their rails', () => {
    const last = mount(<DeflectionBends />)
    fireEvent.keyDown(screen.getByRole('slider', { name: 'HV sag' }), {
      key: 'ArrowRight',
    })
    expect(last()?.hvSagUs).toBeCloseTo(1)
    fireEvent.keyDown(screen.getByRole('slider', { name: 'beam limiter' }), {
      key: 'ArrowRight',
    })
    expect(last()?.abl).toBeCloseTo(0.05)
  })
})

describe('the enhancer drawing on a lab page', () => {
  const BENT = { enhPeakMHz: 2.2, enhPeakQ: 0.6, enhPeakBoost: 2 }

  test('retunes the detail peak across and boosts it up', () => {
    const last = mount(<EnhancerBends />, BENT)
    const peak = screen.getByRole('slider', { name: 'detail peak' })
    fireEvent.keyDown(peak, { key: 'ArrowRight' })
    expect(last()?.enhPeakMHz).toBeCloseTo(2.3)
    expect(last()?.enhPeakBoost).toBeCloseTo(2, 1)
    fireEvent.keyDown(peak, { key: 'ArrowUp' })
    expect(last()?.enhPeakBoost).toBeGreaterThan(2.1)
  })

  test('slides the clamp gate into the picture', () => {
    const last = mount(<EnhancerBends />, BENT)
    const gate = screen.getByRole('slider', { name: 'clamp gate' })
    fireEvent.keyDown(gate, { key: 'ArrowRight' })
    expect(last()?.enhClampUs).toBeCloseTo(0.5, 0)
  })

  test('sets the regeneration and the outer loop from their rails', () => {
    const last = mount(<EnhancerBends />, BENT)
    fireEvent.keyDown(screen.getByRole('slider', { name: 'regeneration' }), {
      key: 'ArrowRight',
    })
    expect(last()?.enhPeakQ).toBeCloseTo(0.62)
    fireEvent.keyDown(screen.getByRole('slider', { name: 'feedback loop' }), {
      key: 'ArrowRight',
    })
    expect(last()?.enhLoopGain).toBeCloseTo(0.05)
  })
})

describe('the recording drawing on a lab page', () => {
  test('lowers the FM ceiling to over-deviate', () => {
    const last = mount(<RecordingBends />, { fmOverdev: 0.5 })
    const ceiling = screen.getByRole('slider', { name: 'FM ceiling' })
    fireEvent.keyDown(ceiling, { key: 'ArrowDown' })
    expect(last()?.fmOverdev).toBeCloseTo(0.56)
    fireEvent.keyDown(ceiling, { key: 'ArrowUp' })
    fireEvent.keyDown(ceiling, { key: 'ArrowUp' })
    expect(last()?.fmOverdev).toBeCloseTo(0.44)
  })

  test('draws no rows under it', () => {
    mount(<RecordingBends />)
    expect(screen.queryAllByRole('slider')).toHaveLength(2)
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

  test.each([
    ['recording', <RecordingBends key="recording" />],
    ['mixer loop', <MixerLoopBends key="mixer" />],
  ])('lie under every handle on their plot in the %s drawing', (_, drawing) => {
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
  })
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
})
