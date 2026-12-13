import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import { STARTERS } from './presetOrder'
import { PRESETS, presetLabel } from './presets'
import { PresetsSection } from './PresetsSection'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

const LABELS = new Map(PRESETS.map(p => [presetLabel(p), p.name]))

function mount() {
  render(
    <PresetsSection
      active={undefined}
      lastPreset={null}
      weights={new Map()}
      onUseSynth={undefined}
      openStage={null}
      onApplyPreset={() => {}}
      onMixStart={() => {}}
      onMix={() => {}}
      onOpenDemo={() => {}}
      saved={null}
    />,
  )
}

const shown = () =>
  screen
    .getAllByRole('button')
    .map(b => LABELS.get(b.getAttribute('aria-label') ?? b.textContent))
    .filter(name => name !== undefined)

describe('the preset shortlist', () => {
  test('leads with clean and then the starters, boldest first', () => {
    mount()
    expect(shown()).toEqual(['clean', ...STARTERS])
  })

  test('puts other recent picks ahead of the starters, latest first', () => {
    localStorage.setItem(
      'video_feedback_recent_presets',
      JSON.stringify(['vhs', STARTERS[3], 'foldover']),
    )
    mount()
    expect(shown()).toEqual([
      'clean',
      'vhs',
      'foldover',
      ...STARTERS.slice(0, 5),
    ])
  })

  test('keeps every tile in place when a starter is picked', () => {
    mount()
    const before = shown()
    const starter = screen
      .getAllByRole('button')
      .find(b => LABELS.get(b.textContent) === STARTERS[2])
    if (starter === undefined) throw new Error('no starter tile')
    fireEvent.click(starter, { detail: 0 })
    expect(shown()).toEqual(before)
  })
})
