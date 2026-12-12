import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { PRESETS, presetLabel } from './presets'
import { PresetMatches } from './PresetsSection'

const mouse = { pointerId: 1, pointerType: 'mouse', isPrimary: true }
const touch = { pointerId: 7, pointerType: 'touch', isPrimary: true }

beforeEach(() => {
  HTMLElement.prototype.setPointerCapture = () => {}
  HTMLElement.prototype.releasePointerCapture = () => {}
  HTMLElement.prototype.hasPointerCapture = () => false
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  for (const k of [
    'setPointerCapture',
    'releasePointerCapture',
    'hasPointerCapture',
  ]) {
    Reflect.deleteProperty(HTMLElement.prototype, k)
  }
})

function mount(name: string) {
  const def = PRESETS.find(p => p.name === name)
  if (def === undefined) throw new Error(`no preset ${name}`)
  const onApplyPreset = vi.fn()
  const onMix = vi.fn()
  const onMixStart = vi.fn()
  render(
    <PresetMatches
      hits={[def]}
      active={undefined}
      lastPreset={null}
      weights={new Map()}
      onUseSynth={undefined}
      onApplyPreset={onApplyPreset}
      onMixStart={onMixStart}
      onMix={onMix}
    />,
  )
  const button = screen.getByRole('button', { name: presetLabel(def) })
  return { button, onApplyPreset, onMix, onMixStart }
}

describe('a preset button', () => {
  test('applies a mouse click once', () => {
    const { button, onApplyPreset, onMix } = mount('vhs')
    fireEvent.pointerDown(button, { ...mouse, button: 0, clientX: 50 })
    fireEvent.pointerUp(button, { ...mouse, clientX: 50 })
    fireEvent.click(button, { detail: 1 })
    expect(onApplyPreset).toHaveBeenCalledOnce()
    expect(onMix).not.toHaveBeenCalled()
  })

  test('applies a keyboard press', () => {
    const { button, onApplyPreset } = mount('vhs')
    fireEvent.click(button, { detail: 0 })
    expect(onApplyPreset).toHaveBeenCalledOnce()
  })

  test('ignores a right-click', () => {
    const { button, onApplyPreset, onMixStart } = mount('vhs')
    fireEvent.pointerDown(button, { ...mouse, button: 2, clientX: 50 })
    fireEvent.pointerUp(button, { ...mouse, clientX: 50 })
    expect(onMixStart).not.toHaveBeenCalled()
    expect(onApplyPreset).not.toHaveBeenCalled()
  })

  test('mixes in on a sideways drag, starting where the slop ran out', () => {
    const { button, onApplyPreset, onMix } = mount('vhs')
    fireEvent.pointerDown(button, { ...mouse, button: 0, clientX: 100 })
    fireEvent.pointerMove(button, { ...mouse, buttons: 1, clientX: 103 })
    expect(onMix).not.toHaveBeenCalled()
    fireEvent.pointerMove(button, { ...mouse, buttons: 1, clientX: 105 })
    fireEvent.pointerMove(button, { ...mouse, buttons: 1, clientX: 165 })
    expect(onMix).toHaveBeenLastCalledWith('vhs', 0.5)
    fireEvent.pointerUp(button, { ...mouse, clientX: 165 })
    expect(onApplyPreset).not.toHaveBeenCalled()
  })

  test('follows a reversal at once after running past full', () => {
    const { button, onMix } = mount('vhs')
    fireEvent.pointerDown(button, { ...mouse, button: 0, clientX: 0 })
    fireEvent.pointerMove(button, { ...mouse, buttons: 1, clientX: 5 })
    fireEvent.pointerMove(button, { ...mouse, buttons: 1, clientX: 245 })
    expect(onMix).toHaveBeenLastCalledWith('vhs', 1)
    fireEvent.pointerMove(button, { ...mouse, buttons: 1, clientX: 185 })
    expect(onMix).toHaveBeenLastCalledWith('vhs', 0.5)
  })

  test('leaves the look alone when a press drifts up or down off it', () => {
    const { button, onApplyPreset } = mount('vhs')
    fireEvent.pointerDown(button, { ...mouse, button: 0, clientY: 10 })
    fireEvent.pointerUp(button, { ...mouse, clientY: 40 })
    expect(onApplyPreset).not.toHaveBeenCalled()
  })

  test('disarms when a mouse moves with no button down', () => {
    const { button, onApplyPreset, onMix } = mount('vhs')
    fireEvent.pointerDown(button, { ...mouse, button: 0, clientX: 100 })
    fireEvent.pointerMove(button, { ...mouse, buttons: 0, clientX: 150 })
    fireEvent.pointerUp(button, { ...mouse, clientX: 150 })
    expect(onMix).not.toHaveBeenCalled()
    expect(onApplyPreset).not.toHaveBeenCalled()
  })

  test('mixes on a touch drag, which reports no buttons', () => {
    const { button, onMix } = mount('vhs')
    fireEvent.pointerDown(button, { ...touch, button: 0, clientX: 100 })
    fireEvent.pointerMove(button, { ...touch, buttons: 0, clientX: 105 })
    fireEvent.pointerMove(button, { ...touch, buttons: 0, clientX: 165 })
    expect(onMix).toHaveBeenLastCalledWith('vhs', 0.5)
  })

  test('drops the gesture when the browser cancels it', () => {
    const { button, onApplyPreset } = mount('vhs')
    fireEvent.pointerDown(button, { ...touch, button: 0, clientX: 100 })
    fireEvent.pointerCancel(button, touch)
    fireEvent.pointerUp(button, { ...touch, clientX: 100 })
    expect(onApplyPreset).not.toHaveBeenCalled()
  })

  test('keeps a click whose capture is released before the pointerup', () => {
    const { button, onApplyPreset } = mount('vhs')
    fireEvent.pointerDown(button, { ...mouse, button: 0, clientX: 50 })
    fireEvent.lostPointerCapture(button, mouse)
    fireEvent.pointerUp(button, { ...mouse, clientX: 50 })
    expect(onApplyPreset).toHaveBeenCalledOnce()
  })

  test('applies clean on a plain click, having no mix to drag', () => {
    const { button, onApplyPreset, onMixStart } = mount('clean')
    fireEvent.pointerDown(button, { ...mouse, button: 0, clientX: 50 })
    fireEvent.pointerUp(button, { ...mouse, clientX: 50 })
    fireEvent.click(button, { detail: 1 })
    expect(onMixStart).not.toHaveBeenCalled()
    expect(onApplyPreset).toHaveBeenCalledOnce()
  })
})

describe('a one-shot preset button', () => {
  test('says it waits for a hit', () => {
    mount('degauss')
    expect(screen.getByText('⚡ one-shot')).toBeTruthy()
  })

  test('fires on a click, even after a sideways drag, and never mixes', () => {
    const { button, onApplyPreset, onMix, onMixStart } = mount('powerOff')
    fireEvent.pointerDown(button, { ...mouse, button: 0, clientX: 50 })
    fireEvent.pointerMove(button, { ...mouse, buttons: 1, clientX: 120 })
    fireEvent.pointerUp(button, { ...mouse, clientX: 120 })
    fireEvent.click(button, { detail: 1 })
    expect(onApplyPreset).toHaveBeenCalledOnce()
    expect(onMixStart).not.toHaveBeenCalled()
    expect(onMix).not.toHaveBeenCalled()
  })

  test('is unmarked on a steady preset', () => {
    mount('vhs')
    expect(screen.queryByText('⚡ one-shot')).toBeNull()
  })
})
