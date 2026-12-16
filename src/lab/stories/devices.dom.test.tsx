import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { CableBox } from './cablebox'
import { Dimmer } from './dimmer'
import { Remote } from './remote'

afterEach(cleanup)

const press = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }))

describe('the photographed remote', () => {
  const mount = () => {
    const handlers = {
      onPower: vi.fn(),
      onMute: vi.fn(),
      onCaptions: vi.fn(),
      onPrevious: vi.fn(),
      onDigit: vi.fn<(digit: number) => void>(),
      onEnter: vi.fn(),
      onSource: vi.fn(),
      onSetup: vi.fn(),
      onRecord: vi.fn(),
      onChannel: vi.fn(),
      onVolume: vi.fn(),
      onTransport: vi.fn(),
      onTracking: vi.fn(),
    }
    render(
      <Remote
        live
        muted={false}
        captioned={false}
        transport="play"
        {...handlers}
      />,
    )
    return handlers
  }

  test('sends ENTER from both ENTER and SELECT', () => {
    const { onEnter } = mount()
    press('Enter')
    press('Select')
    expect(onEnter).toHaveBeenCalledTimes(2)
  })

  test('reaches SOURCE INDEX, the VCR setup and record', () => {
    const { onSource, onSetup, onRecord } = mount()
    press('Source index')
    press('Setup')
    press('Record')
    for (const handler of [onSource, onSetup, onRecord])
      expect(handler).toHaveBeenCalledTimes(1)
  })

  test('sends each digit', () => {
    const { onDigit } = mount()
    for (let d = 0; d <= 9; d++) press(`${d}`)
    expect(onDigit.mock.calls.map(([d]) => d)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
    ])
  })

  test('steps the channel and the volume in both directions', () => {
    const { onChannel, onVolume } = mount()
    press('Channel up')
    press('Channel down')
    press('Volume up')
    press('Volume down')
    expect(onChannel.mock.calls).toEqual([[1], [-1]])
    expect(onVolume.mock.calls).toEqual([[1], [-1]])
  })

  test('drives the VCR transport', () => {
    const { onTransport } = mount()
    press('Stop')
    press('Play')
    press('Pause')
    press('Rewind')
    press('Fast forward')
    expect(onTransport.mock.calls).toEqual([
      ['stop'],
      ['play'],
      ['pause'],
      ['rew'],
      ['ff'],
    ])
  })

  test('trims the VCR tracking with the ADJUST keys', () => {
    const { onTracking } = mount()
    press('Tracking up')
    press('Tracking down')
    expect(onTracking.mock.calls).toEqual([[1], [-1]])
  })

  test('reaches power, mute, captions and the previous channel', () => {
    const { onPower, onMute, onCaptions, onPrevious } = mount()
    press('Power')
    press('Mute')
    press('Captions')
    press('Previous channel')
    for (const handler of [onPower, onMute, onCaptions, onPrevious])
      expect(handler).toHaveBeenCalledTimes(1)
  })

  test('shows a pressed transport key only while the VCR is live', () => {
    render(
      <Remote
        live={false}
        muted={false}
        captioned={false}
        transport="play"
        onPower={vi.fn()}
        onMute={vi.fn()}
        onCaptions={vi.fn()}
        onPrevious={vi.fn()}
        onDigit={vi.fn()}
        onEnter={vi.fn()}
        onSource={vi.fn()}
        onSetup={vi.fn()}
        onRecord={vi.fn()}
        onChannel={vi.fn()}
        onVolume={vi.fn()}
        onTransport={vi.fn()}
        onTracking={vi.fn()}
      />,
    )
    expect(
      screen.getByRole('button', { name: 'Play' }).getAttribute('aria-pressed'),
    ).toBe('false')
  })
})

describe('the photographed decoder box', () => {
  const mount = (powered: boolean, trimUs = 2) => {
    const handlers = {
      setPowered: vi.fn(),
      setTrim: vi.fn(),
      toggle: vi.fn(),
    }
    render(
      <CableBox
        powered={powered}
        trimUs={trimUs}
        idle={false}
        onWake={vi.fn()}
        {...handlers}
      />,
    )
    return handlers
  }

  test('reads Off and On from the knob', () => {
    mount(false)
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe(
      'Off',
    )
    cleanup()
    mount(true, 2.5)
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe(
      'On, gate 2.5 microseconds',
    )
  })

  test('toggles from the keyboard and trims only while on', () => {
    const off = mount(false)
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'Enter' })
    expect(off.toggle).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' })
    expect(off.setPowered).toHaveBeenCalledWith(true)
    cleanup()
    const on = mount(true, 2)
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowLeft' })
    expect(on.setTrim).toHaveBeenCalledTimes(1)
    expect(on.setTrim.mock.calls[0]?.[0]).toBeLessThan(2)
  })
  test('wakes instead of turning while idle', () => {
    const onWake = vi.fn()
    const toggle = vi.fn()
    render(
      <CableBox
        powered={false}
        trimUs={2}
        setPowered={vi.fn()}
        setTrim={vi.fn()}
        toggle={toggle}
        idle
        onWake={onWake}
      />,
    )
    const knob = screen.getByRole('slider')
    fireEvent.pointerDown(knob)
    fireEvent.pointerUp(knob)
    fireEvent.keyDown(knob, { key: 'Enter' })
    expect(onWake).toHaveBeenCalledTimes(2)
    expect(toggle).not.toHaveBeenCalled()
  })

  test('rings until the knob is first grabbed', () => {
    mount(false)
    const knob = screen.getByRole('slider')
    expect(knob.dataset.touched).toBe('false')
    fireEvent.keyDown(knob, { key: 'Enter' })
    expect(knob.dataset.touched).toBe('true')
  })
})

describe('the photographed dimmer', () => {
  const mount = (level = 10, lit = true) => {
    const handlers = { setLevel: vi.fn(), toggle: vi.fn() }
    render(<Dimmer level={level} lit={lit} {...handlers} />)
    return handlers
  }

  test('steps the slider from the keyboard', () => {
    const { setLevel } = mount(5)
    const slider = screen.getByRole('slider', { name: 'Lamp dimmer' })
    fireEvent.keyDown(slider, { key: 'ArrowUp' })
    fireEvent.keyDown(slider, { key: 'ArrowDown' })
    expect(setLevel.mock.calls).toEqual([[6], [4]])
  })

  test('rings until the slide is first grabbed', () => {
    mount(5)
    const slider = screen.getByRole('slider', { name: 'Lamp dimmer' })
    expect(slider.dataset.touched).toBe('false')
    fireEvent.keyDown(slider, { key: 'ArrowUp' })
    expect(slider.dataset.touched).toBe('true')
  })

  test('flips the paddle', () => {
    const { toggle } = mount(5, false)
    const paddle = screen.getByRole('button', { name: 'Lamp switch' })
    expect(paddle.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(paddle)
    expect(toggle).toHaveBeenCalledTimes(1)
  })
})

describe('the help buttons', () => {
  test('open a note, and close it on Escape or a press elsewhere', () => {
    render(
      <CableBox
        powered={false}
        trimUs={2}
        setPowered={vi.fn()}
        setTrim={vi.fn()}
        toggle={vi.fn()}
        idle={false}
        onWake={vi.fn()}
      />,
    )
    const [first] = screen.getAllByRole('button', {
      name: 'What is the decoder?',
    })
    fireEvent.click(first!)
    expect(screen.getAllByRole('note')).toHaveLength(1)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryAllByRole('note')).toHaveLength(0)
    fireEvent.click(first!)
    fireEvent.pointerDown(document.body)
    expect(screen.queryAllByRole('note')).toHaveLength(0)
  })
})
