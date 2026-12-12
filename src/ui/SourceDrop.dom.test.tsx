import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import { SourceDrop } from './SourceDrop'

import type { StashSlot } from './fileStash'

afterEach(cleanup)

function mount() {
  const files: [StashSlot, string][] = []
  const urls: [StashSlot, string][] = []
  render(
    <SourceDrop
      onFile={(slot, file) => files.push([slot, file.name])}
      onUrl={(slot, url) => urls.push([slot, url])}
    />,
  )
  return { files, urls }
}

const video = new File(['x'], 'clip.mp4', { type: 'video/mp4' })
const text = new File(['x'], 'notes.txt', { type: 'text/plain' })

function drag(type: string, files: File[], shiftKey = false) {
  const e = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperties(e, {
    dataTransfer: { value: { types: ['Files'], files } },
    shiftKey: { value: shiftKey },
  })
  act(() => {
    window.dispatchEvent(e)
  })
  return e
}

function paste(content: string, target: EventTarget = window) {
  const e = new Event('paste', { bubbles: true })
  Object.defineProperty(e, 'clipboardData', {
    value: { files: [], getData: () => content },
  })
  act(() => {
    target.dispatchEvent(e)
  })
}

describe('dropping a file on the window', () => {
  test('plays a dropped video on A', () => {
    const { files } = mount()
    expect(drag('drop', [video]).defaultPrevented).toBe(true)
    expect(files).toEqual([['a', 'clip.mp4']])
  })

  test('plays it on B with shift held', () => {
    const { files } = mount()
    drag('drop', [video], true)
    expect(files).toEqual([['b', 'clip.mp4']])
  })

  test('skips a file that is not a picture', () => {
    const { files } = mount()
    drag('drop', [text])
    expect(files).toEqual([])
  })

  test('says which deck a drag will land on, and clears when it leaves', () => {
    mount()
    drag('dragenter', [video])
    expect(screen.getByText('drop to play on A')).toBeDefined()
    drag('dragleave', [video])
    expect(screen.queryByText('drop to play on A')).toBeNull()
  })
})

describe('pasting', () => {
  test('plays a pasted address on A', () => {
    const { urls } = mount()
    paste('https://example.com/clip.mp4')
    expect(urls).toEqual([['a', 'https://example.com/clip.mp4']])
  })

  test('leaves text that is not an address alone', () => {
    const { urls } = mount()
    paste('hello there')
    expect(urls).toEqual([])
  })

  test('leaves a paste into a text field alone', () => {
    const { urls } = mount()
    const field = document.createElement('input')
    document.body.append(field)
    paste('https://example.com/clip.mp4', field)
    field.remove()
    expect(urls).toEqual([])
  })
})
