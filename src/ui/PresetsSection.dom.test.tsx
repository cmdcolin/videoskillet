import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { STARTERS } from './presetOrder'
import { PRESET_BY_NAME, PRESETS, presetLabel } from './presets'
import { PresetMatches, PresetsSection } from './PresetsSection'

import type { Controls } from '../core/controls'
import type { PresetDef } from './presets'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

const LABELS = new Map(PRESETS.map(p => [presetLabel(p), p.name]))
const presetOn = (b: HTMLElement) =>
  LABELS.get(b.textContent.replace('⚡ one-shot', ''))

const noop = () => {}

function mount(
  hits: readonly PresetDef[] = [],
  active?: PresetDef,
  heading: Controls | null = null,
) {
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
        active={active}
        morphStore={{ subscribe: () => noop, get: () => null }}
        getGlideTarget={() => heading}
        lastPreset={null}
        weights={new Map()}
        onUseSynth={undefined}
        openStage={null}
        onApplyPreset={noop}
        onMixStart={noop}
        onMix={noop}
        onOpenDemo={noop}
        compare={null}
      />
    </>,
  )
}

const shown = () =>
  screen
    .getAllByRole('button')
    .map(presetOn)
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
  const button = screen.getAllByRole('button').find(b => presetOn(b) === name)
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

describe('a fired one-shot', () => {
  test('is captioned and can be favourited after it fires', () => {
    const shot = PRESET_BY_NAME.get('powerOff')
    if (shot === undefined) throw new Error('no powerOff preset')
    localStorage.setItem(
      'video_feedback_recent_presets',
      JSON.stringify(['powerOff']),
    )
    mount()
    press('powerOff')
    expect(screen.getByText(shot.blurb, { exact: false })).toBeDefined()
    fireEvent.click(
      screen.getByRole('button', {
        name: `☆ favourite “${presetLabel(shot)}”`,
      }),
    )
    expect(
      JSON.parse(
        localStorage.getItem('video_feedback_favourite_presets') ?? '',
      ),
    ).toEqual(['powerOff'])
    press(STARTERS[0] ?? '')
    expect(screen.queryByText(shot.blurb, { exact: false })).toBeNull()
  })
})

describe('while a morph travels', () => {
  test('captions the preset it is heading for, not the one it left', () => {
    const from = PRESET_BY_NAME.get('clean')
    const to = PRESET_BY_NAME.get('vhs')
    if (from === undefined || to === undefined) throw new Error('no preset')
    mount([], from, { ...DEFAULT_CONTROLS, ...to.patch })
    expect(screen.getByText(to.blurb)).toBeDefined()
    expect(screen.queryByText(from.blurb)).toBeNull()
  })
})
