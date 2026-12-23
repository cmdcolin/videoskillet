import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, test } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { Listeners } from '../core/listeners'
import { SOURCE_DESC, SOURCE_MODES } from '../sources/modes'
import { ControlsContext, ControlStoreContext } from './ControlsContext'
import { mixLevel, mixModeOf } from './mixModel'
import { SourceLine } from './SourceLine'

import type { ControlKey, Controls } from '../core/controls'
import type { SourceBMode, SourceMode } from '../sources/modes'
import type { ControlsApi } from './ControlsContext'
import type { AudioMode } from './useAudio'

afterEach(cleanup)

const nothing = () => {}

const stubApi = (
  hands: Pick<ControlsApi, 'writeControls' | 'beginHand'>,
): ControlsApi => ({
  lockedValue: () => null,
  writeControl: nothing,
  favorites: new Set<ControlKey>(),
  toggleFavorite: nothing,
  midiReady: false,
  bindLabel: () => null,
  armed: null,
  toggleArm: nothing,
  pickup: () => undefined,
  clockLive: false,
  syncLabel: () => null,
  cycleSync: nothing,
  mutateGroup: nothing,
  resetControl: nothing,
  resetSeconds: 0,
  resetGroup: nothing,
  driftingGroups: new Set<string>(),
  driftMode: 'wander',
  toggleGroupDrift: nothing,
  landCard: nothing,
  startFault: () => undefined,
  ...hands,
})

function Decks(props: {
  a: SourceMode
  b: SourceBMode
  aName: string
  log: string[]
}) {
  const [a, setA] = useState<SourceMode>(props.a)
  const [b, setB] = useState<SourceBMode>(props.b)
  const [sound, setSound] = useState<AudioMode>('off')
  return (
    <SourceLine
      a={{
        tag: 'A',
        mode: a,
        name: props.aName,
        select: m => {
          props.log.push(`a:${m}`)
          setA(m)
        },
      }}
      b={{
        tag: 'B',
        mode: b,
        name: '',
        select: m => {
          props.log.push(`b:${m}`)
          setB(m)
        },
      }}
      offered={SOURCE_MODES}
      sound={{
        mode: sound,
        name: '',
        select: m => {
          props.log.push(`sound:${m}`)
          setSound(m)
        },
      }}
    />
  )
}

function mount(
  o: { a?: SourceMode; b?: SourceBMode; aName?: string; board?: Controls } = {},
) {
  const log: string[] = []
  const listeners = new Listeners()
  let board = o.board ?? DEFAULT_CONTROLS
  let hands = 0
  const store = { subscribe: listeners.subscribe, get: () => board }
  const api = stubApi({
    beginHand: () => {
      hands += 1
    },
    writeControls: next => {
      board = next
      listeners.emit()
    },
  })
  render(
    <ControlStoreContext value={store}>
      <ControlsContext value={api}>
        <Decks
          a={o.a ?? 'bars'}
          b={o.b ?? 'bars'}
          aName={o.aName ?? ''}
          log={log}
        />
      </ControlsContext>
    </ControlStoreContext>,
  )
  return { log, board: () => board, hands: () => hands }
}

const deck = (tag: string) =>
  screen.getByRole('button', { name: `source ${tag}` })

const menuOf = (tag: string) => {
  const id = deck(tag).getAttribute('popovertarget') ?? ''
  const menu = document.getElementById(id)
  if (menu === null) throw new Error(`no menu for ${tag}`)
  return within(menu)
}

const mix = () => screen.getByRole('button', { name: /^mix: / })

const mode = (name: string) => {
  const menu = document.getElementById(
    mix().getAttribute('popovertarget') ?? '',
  )
  const found = [...(menu?.querySelectorAll('button') ?? [])].find(el =>
    el.textContent.replace('✓', '').startsWith(name),
  )
  if (found === undefined) throw new Error(`no mode ${name}`)
  return found
}

describe('the source line', () => {
  test('picks the audio input from a menu beside the mix', () => {
    const { log } = mount()
    const sound = () => screen.getByRole('button', { name: 'sound' })
    expect(sound().textContent).toContain('sound')
    const id = sound().getAttribute('popovertarget') ?? ''
    fireEvent.click(
      within(document.getElementById(id)!).getByRole('button', {
        name: /microphone/,
        hidden: true,
      }),
    )
    expect(log).toContain('sound:mic')
    expect(sound().textContent).toContain('microphone')
  })

  test('shows what each deck is playing', () => {
    mount({ a: 'webcam' })
    expect(deck('A').textContent).toBe('Acamera▾')
    expect(deck('B').textContent).toBe('Bbars▾')
  })

  test('names a loaded file on its deck', () => {
    mount({ a: 'file', aName: 'holiday.mp4' })
    expect(deck('A').textContent).toContain('holiday.mp4')
  })

  test('offers every source in the menu and picks from it', () => {
    const { log } = mount()
    const titles = menuOf('A')
      .getAllByRole('button', { hidden: true })
      .map(el => el.title)
    expect(SOURCE_MODES.filter(m => !titles.includes(SOURCE_DESC[m]))).toEqual(
      [],
    )
    fireEvent.click(menuOf('A').getByTitle(SOURCE_DESC.teletype))
    expect(log).toEqual(['a:teletype'])
  })

  test('offers off on B alone', () => {
    const { log } = mount()
    expect(menuOf('A').queryByTitle(SOURCE_DESC.none)).toBeNull()
    fireEvent.click(menuOf('B').getByTitle(SOURCE_DESC.none))
    expect(log).toEqual(['b:none'])
  })

  test('moves B in with the fader', () => {
    const { board } = mount()
    fireEvent.change(screen.getByRole('slider', { name: 'how much of B' }), {
      target: { value: '0.4' },
    })
    expect(mixLevel(board())).toBeCloseTo(0.4)
  })

  test('names the way A and B combine and switches it from the menu', () => {
    const { board } = mount()
    expect(mix().textContent).toBe('mixsum▾')
    expect(mode('sum').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(mode('key'))
    expect(mixModeOf(board())).toBe('key')
    expect(mode('key').getAttribute('aria-pressed')).toBe('true')
    expect(mix().textContent).toBe('mixkey▾')
  })

  test('steps the wipe shape when wipe is pressed again', () => {
    const { board } = mount()
    fireEvent.click(mode('wipe'))
    fireEvent.click(mode('wipe'))
    expect(board().wipeMode).toBe(2)
    expect(mix().textContent).toBe('mixwipe ↕▾')
    expect(mode('wipe').hasAttribute('popovertarget')).toBe(false)
  })

  test('keeps the preset values when the lit mode is pressed again', () => {
    const board0 = { ...DEFAULT_CONTROLS, aGain: 0.3 }
    const { board, hands } = mount({ board: board0 })
    fireEvent.click(mode('sum'))
    expect([board(), hands()]).toEqual([board0, 0])
  })

  test('turns B back on when the mixer is touched with B off', () => {
    const { log } = mount({ b: 'none' })
    fireEvent.click(mode('dissolve'))
    expect(log).toEqual(['b:bars'])
  })

  test('leaves B off and the undo history alone when a key passes over the fader', () => {
    const { log, hands } = mount({ b: 'none' })
    const fader = screen.getByRole('slider', { name: 'how much of B' })
    fireEvent.keyDown(fader, { key: 'Tab' })
    fireEvent.keyDown(fader, { key: 'Shift' })
    expect([log, hands()]).toEqual([[], 0])
    fireEvent.keyDown(fader, { key: 'ArrowRight' })
    expect([log, hands()]).toEqual([['b:bars'], 1])
  })
})
