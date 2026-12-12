import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, test } from 'vitest'

import { SOURCE_DESC, SOURCE_MODES } from '../sources/modes'
import { SourceLine } from './SourceLine'

import type { SourceBMode, SourceMode } from '../sources/modes'

afterEach(cleanup)

function Harness(props: {
  a?: SourceMode
  b?: SourceBMode
  aName?: string
  log: string[]
}) {
  const [a, setA] = useState<SourceMode>(props.a ?? 'bars')
  const [b, setB] = useState<SourceBMode>(props.b ?? 'none')
  return (
    <SourceLine
      a={{
        tag: 'A',
        mode: a,
        name: props.aName ?? '',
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
    />
  )
}

function mount(props: Omit<Parameters<typeof Harness>[0], 'log'> = {}) {
  const log: string[] = []
  render(<Harness {...props} log={log} />)
  return log
}

const row = (tag: string) =>
  within(screen.getByRole('group', { name: `source ${tag}` })).getAllByRole(
    'button',
  )

const rows = () => ({ a: row('A'), b: row('B') })

const cells = (buttons: HTMLElement[]) =>
  buttons.filter(el => el.textContent !== 'B')

const cell = (buttons: HTMLElement[], text: string) => {
  const found = buttons.find(el => el.textContent.startsWith(text))
  if (found === undefined) throw new Error(`no cell starting “${text}”`)
  return found
}

describe('the source line', () => {
  test('lights the pattern that is playing, with a hint that it steps', () => {
    mount()
    const lit = rows().a.filter(
      el => el.getAttribute('aria-pressed') === 'true',
    )
    expect(lit.map(el => el.textContent)).toEqual(['bars ›'])
  })

  test('steps to the next pattern when the lit one is pressed again', () => {
    const log = mount()
    fireEvent.click(cell(rows().a, 'bars'))
    fireEvent.click(cell(rows().a, 'sweep'))
    expect(log).toEqual(['a:sweep', 'a:tv static'])
  })

  test('starts on bars when pattern is pressed from another source', () => {
    const log = mount({ a: 'webcam' })
    fireEvent.click(cell(rows().a, 'pattern'))
    expect(log).toEqual(['a:bars'])
  })

  test('opens the file picker, the camera and an archive roll in one press each', () => {
    const log = mount()
    fireEvent.click(cell(rows().a, 'file'))
    fireEvent.click(cell(rows().a, 'camera'))
    fireEvent.click(cell(rows().a, 'archive'))
    expect(log).toEqual(['a:file', 'a:webcam', 'a:ia-random'])
  })

  test('names a loaded file in its cell', () => {
    mount({ a: 'file', aName: 'holiday.mp4' })
    expect(cell(rows().a, 'holiday').getAttribute('aria-pressed')).toBe('true')
  })

  test('opens the rest under its own row and closes on a pick', () => {
    const log = mount()
    fireEvent.click(cell(rows().a, 'more'))
    fireEvent.click(cell(rows().a, 'text'))
    expect(log).toEqual(['a:teletype'])
    expect(rows().a).toHaveLength(5)
  })

  test('reaches every source from the line', () => {
    mount()
    fireEvent.click(cell(rows().a, 'more'))
    const extras = rows().a.map(el => el.title)
    const direct: SourceMode[] = [
      'bars',
      'sweep',
      'tv static',
      'vhs static',
      'synth',
      'file',
      'webcam',
      'ia-random',
    ]
    const missed = SOURCE_MODES.filter(
      mode => !direct.includes(mode) && !extras.includes(SOURCE_DESC[mode]),
    )
    expect(missed).toEqual([])
  })

  test('draws B the same shape as A while B is off', () => {
    mount()
    const { a, b } = rows()
    expect(cells(b).length).toBe(a.length)
    expect(
      b.some(
        el =>
          el.getAttribute('aria-pressed') === 'true' && el.textContent !== 'B',
      ),
    ).toBe(false)
  })

  test('turns B on and off from its tag', () => {
    const log = mount()
    const tag = () => cell(rows().b, 'B')
    fireEvent.click(tag())
    expect(tag().getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(tag())
    expect(log).toEqual(['b:bars', 'b:none'])
  })

  test('starts B on whatever is pressed in its row', () => {
    const log = mount()
    fireEvent.click(cell(rows().b, 'camera'))
    expect(log).toEqual(['b:webcam'])
  })
})
