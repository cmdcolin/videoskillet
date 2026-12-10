import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import {
  ChyronBends,
  DeflectionBends,
  FeedPlugBends,
  GhostBends,
  LabDrawing,
  MixerLoopBends,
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
})

describe('the ghost drawing on a lab page', () => {
  test('moves the echo later with one arrow and stronger with another', () => {
    const last = mount(<GhostBends />, { ghostDelayUs: 4, ghostGain: 0.5 })
    const echo = screen.getByRole('slider', { name: 'ghost echo' })
    fireEvent.keyDown(echo, { key: 'ArrowRight' })
    expect(last()?.ghostDelayUs).toBeCloseTo(4.5)
    fireEvent.keyDown(echo, { key: 'ArrowUp' })
    expect(last()?.ghostGain).toBeCloseTo(0.55)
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
