import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { DrumsContext, useDrumMachine } from '../drumMachine'
import { asEngine, fakeEngine, storyProps } from '../fakeEngine'
import { labApi } from '../labApi'
import { FIRST_CODE, runSound } from '../soundCode'
import { CodePanel } from './code'

import type { FakeEngine } from '../fakeEngine'
import type * as SoundCode from '../soundCode'

const halt = vi.fn()
vi.mock('../soundCode', async original => ({
  ...(await original<typeof SoundCode>()),
  runSound: vi.fn(() => halt),
}))
vi.mock('../techno', () => ({
  technoLoop: () => Promise.resolve('blob:techno'),
  breakbeatLoop: () => Promise.resolve('blob:break'),
  fastTechnoLoop: () => Promise.resolve('blob:fast'),
  songLoop: () => Promise.resolve('blob:song'),
  stepsLoop: () => Promise.resolve('blob:steps'),
  bassHit: () => Promise.resolve('blob:hit'),
}))

let playLoop = () => {}
function Booth({ engine, on }: { engine: FakeEngine; on: boolean }) {
  const drums = useDrumMachine(asEngine(engine), 1)
  useEffect(() => {
    playLoop = () => drums.toggleTrack(0)
  })
  return (
    <DrumsContext value={drums}>
      <CodePanel {...storyProps(engine, { on })} />
    </DrumsContext>
  )
}

const button = (name: string) => screen.queryByRole('button', { name })
const editor = () => screen.getByLabelText<HTMLTextAreaElement>('Code')

let view: ReturnType<typeof render>
let engine: FakeEngine
beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  engine = fakeEngine()
  view = render(<Booth engine={engine} on />)
})
afterEach(() => {
  act(() => {
    if (button('Reset the code')) fireEvent.click(button('Reset the code')!)
  })
  cleanup()
  vi.restoreAllMocks()
})

test('runs what was typed, and stops it', () => {
  fireEvent.change(editor(), { target: { value: 'tv.set({})' } })
  fireEvent.keyDown(editor(), { key: 'Enter', ctrlKey: true })
  expect(vi.mocked(runSound).mock.lastCall![1]).toBe('tv.set({})')
  fireEvent.click(button('Stop')!)
  expect(halt).toHaveBeenCalledTimes(1)
  expect(button('Stop')).toBeNull()
})

test('says what went wrong, to the reader and to a script', () => {
  vi.mocked(runSound).mockImplementationOnce(() => {
    throw new Error('no such thing')
  })
  let said = ''
  act(() => {
    said = labApi.code!.run('nope')
  })
  expect(said).toBe('no such thing')
  expect(screen.getByRole('alert').textContent).toBe('no such thing')
  expect(editor().value).toBe('nope')
})

test('another sound, the power switch and leaving each stop it', () => {
  fireEvent.click(button('Run')!)
  act(() => playLoop())
  expect(halt).toHaveBeenCalledTimes(1)
  fireEvent.click(button('Run')!)
  view.rerender(<Booth engine={engine} on={false} />)
  expect(halt).toHaveBeenCalledTimes(2)
  view.rerender(<Booth engine={engine} on />)
  fireEvent.click(button('Run')!)
  view.unmount()
  expect(halt).toHaveBeenCalledTimes(3)
})

test('keeps what was typed for the next visit', () => {
  fireEvent.change(editor(), { target: { value: '// mine' } })
  view.unmount()
  view = render(<Booth engine={engine} on />)
  expect(editor().value).toBe('// mine')
  fireEvent.click(button('Reset the code')!)
  expect(editor().value).toBe(FIRST_CODE)
})
