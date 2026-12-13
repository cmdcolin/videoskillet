import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import { STARTERS } from './presetOrder'
import { PRESET_BY_NAME, PRESETS, presetLabel } from './presets'
import { PresetMatches, PresetsSection } from './PresetsSection'

import type { PresetDef } from './presets'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

const LABELS = new Map(PRESETS.map(p => [presetLabel(p), p.name]))

const noop = () => {}

function mount(hits: readonly PresetDef[] = []) {
  render(
    <>
      <PresetMatches
        hits={hits}
        active={undefined}
        lastPreset={null}
        weights={new Map()}
        onUseSynth={undefined}
        onApplyPreset={noop}
        onMixStart={noop}
        onMix={noop}
      />
      <PresetsSection
        active={undefined}
        lastPreset={null}
        weights={new Map()}
        onUseSynth={undefined}
        openStage={null}
        onApplyPreset={noop}
        onMixStart={noop}
        onMix={noop}
        onOpenDemo={noop}
        saved={null}
      />
    </>,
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

const press = (name: string) => {
  const button = screen
    .getAllByRole('button')
    .find(b => LABELS.get(b.textContent) === name)
  if (button === undefined) throw new Error(`no button for ${name}`)
  fireEvent.click(button, { detail: 0 })
}

describe('recent presets', () => {
  test('keeps a pick from search results when the catalog notes its next pick', () => {
    const vhs = PRESET_BY_NAME.get('vhs')
    if (vhs === undefined) throw new Error('no vhs preset')
    mount([vhs])
    press('vhs')
    expect(shown().slice(0, 3)).toEqual(['vhs', 'clean', 'vhs'])
    press(STARTERS[0] ?? '')
    expect(
      JSON.parse(localStorage.getItem('video_feedback_recent_presets') ?? ''),
    ).toEqual([STARTERS[0], 'vhs'])
  })
})
