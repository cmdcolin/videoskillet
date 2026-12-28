import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { ClipButton, ClipCard } from './clip'
import { fakeEngine } from './fakeEngine'
import { useClip } from './useClip'
import { useShareLink } from './useShareLink'

import type { Engine } from '../core/gpu/pipeline'
import type * as LabDiagram from '../ui/LabDiagram'

const coarse = vi.hoisted(() => ({ on: false }))
const take = vi.hoisted(() => ({
  recording: false,
  toggle: vi.fn<() => void>(),
  finish: (() => {}) as (blob: Blob, name: string) => void,
  fail: (() => {}) as (message: string) => void,
}))

vi.mock('../ui/LabDiagram', async original => {
  const real = await original<typeof LabDiagram>()
  return {
    ...real,
    useMediaQuery: () => coarse.on,
    useCapture: (
      _canvas: unknown,
      _name: string,
      fail: (message: string) => void,
      finish: (blob: Blob, name: string) => void,
    ) => {
      take.finish = finish
      take.fail = fail
      return {
        recording: take.recording,
        finishing: false,
        toggleRecord: take.toggle,
      }
    },
  }
})

const drawAtLeast = vi.fn<(width: number) => void>()
const said = vi.fn<(message: string) => void>()

const ENGINE = fakeEngine() as unknown as Engine

function Lab() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const clip = useClip(canvas, ENGINE, 'feedback', drawAtLeast, said)
  return (
    <>
      <canvas ref={canvas} />
      <ClipButton clip={clip} disabled={false} />
      <ClipCard clip={clip} />
    </>
  )
}

function Share() {
  const link = useShareLink('lab')
  return (
    <button onClick={link.share}>
      {link.said === '' ? 'Share' : link.said}
    </button>
  )
}

const film = new Blob(['x'], { type: 'video/mp4' })
const saved = vi.fn<() => void>()

beforeEach(() => {
  coarse.on = false
  take.recording = false
  vi.clearAllMocks()
  URL.createObjectURL = () => 'blob:clip'
  URL.revokeObjectURL = () => {}
  HTMLAnchorElement.prototype.click = saved
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('draws the picture larger while a clip runs, and only then', () => {
  render(<Lab />)
  fireEvent.click(screen.getByRole('button', { name: 'Save a clip' }))
  expect(drawAtLeast).toHaveBeenLastCalledWith(960)
  expect(take.toggle).toHaveBeenCalledOnce()
  act(() => take.finish(film, 'a.mp4'))
  expect(drawAtLeast).toHaveBeenLastCalledWith(0)
  expect(saved).toHaveBeenCalledOnce()
})

test('puts the size back and says why when filming fails', () => {
  render(<Lab />)
  fireEvent.click(screen.getByRole('button', { name: 'Save a clip' }))
  act(() => take.fail('no encoder'))
  expect(drawAtLeast).toHaveBeenLastCalledWith(0)
  expect(said).toHaveBeenCalledWith('no encoder')
})

test('names the way to stop, with the time so far', () => {
  take.recording = true
  render(<Lab />)
  expect(screen.getByRole('button').textContent).toMatch(/^Stop \d:\d\d$/)
})

test('a clip ends when the page is hidden', () => {
  take.recording = true
  render(<Lab />)
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
  document.dispatchEvent(new Event('visibilitychange'))
  expect(take.toggle).toHaveBeenCalledOnce()
})

test('a phone holds the clip for its share sheet', async () => {
  coarse.on = true
  const share = vi.fn<() => Promise<void>>(() => Promise.resolve())
  Object.assign(navigator, { canShare: () => true, share })
  render(<Lab />)
  act(() => take.finish(film, 'a.mp4'))
  expect(saved).not.toHaveBeenCalled()
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Share or save' }))
    await Promise.resolve()
  })
  expect(share).toHaveBeenCalledOnce()
  expect(screen.queryByRole('group', { name: 'Your clip' })).toBeNull()
})

test('copies a link to the setup and says so', async () => {
  const writeText = vi.fn<(text: string) => Promise<void>>(() =>
    Promise.resolve(),
  )
  Object.assign(navigator, { clipboard: { writeText } })
  render(<Share />)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Share' }))
    await Promise.resolve()
  })
  expect(writeText).toHaveBeenCalledWith(location.href)
  expect(screen.getByRole('button', { name: 'Link copied' })).toBeTruthy()
})
