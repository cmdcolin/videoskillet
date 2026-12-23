import { act, cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import { SourceDrop } from './SourceDrop'

import type { StashSlot } from './fileStash'

afterEach(cleanup)

function mount(container?: HTMLElement) {
  const files: [StashSlot, string][] = []
  const urls: [StashSlot, string][] = []
  const songs: string[] = []
  render(
    <SourceDrop
      onFile={(slot, file) => files.push([slot, file.name])}
      onUrl={(slot, url) => urls.push([slot, url])}
      onSound={file => songs.push(file.name)}
    />,
    container === undefined ? {} : { container },
  )
  return { files, urls, songs }
}

function popout() {
  const frame = document.createElement('iframe')
  document.body.append(frame)
  const view = frame.contentWindow
  if (view === null) throw new Error('no popout window')
  return { view, close: () => frame.remove() }
}

const video = new File(['x'], 'clip.mp4', { type: 'video/mp4' })
const song = new File(['x'], 'song.mp3', { type: 'audio/mpeg' })
const text = new File(['x'], 'notes.txt', { type: 'text/plain' })

function drag(
  type: string,
  files: File[],
  shiftKey = false,
  view: Window = window,
) {
  const e = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperties(e, {
    dataTransfer: { value: { types: ['Files'], files } },
    shiftKey: { value: shiftKey },
  })
  act(() => {
    view.dispatchEvent(e)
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

  test('plays a dropped song as the sound, on neither deck', () => {
    const { files, songs } = mount()
    drag('drop', [song])
    expect(songs).toEqual(['song.mp3'])
    expect(files).toEqual([])
  })

  test('skips a file that is not a picture or a sound', () => {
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

describe('with the panel popped out', () => {
  test('plays a file dropped on the popout window', () => {
    const pop = popout()
    const { files } = mount(pop.view.document.body)
    drag('drop', [video], false, pop.view)
    pop.close()
    expect(files).toEqual([['a', 'clip.mp4']])
  })

  test('still plays a file dropped on the main window', () => {
    const pop = popout()
    const { files } = mount(pop.view.document.body)
    drag('drop', [video])
    pop.close()
    expect(files).toEqual([['a', 'clip.mp4']])
  })

  test('shows the drop card in the window the drag is over', () => {
    const pop = popout()
    mount(pop.view.document.body)
    drag('dragenter', [video])
    const inMain = screen.queryByText('drop to play on A')
    drag('dragleave', [video])
    drag('dragenter', [video], false, pop.view)
    const inPop = within(pop.view.document.body).queryByText(
      'drop to play on A',
    )
    pop.close()
    expect([inMain === null, inPop === null]).toEqual([false, false])
  })

  test('leaves a paste into a text field in the popout alone', () => {
    const pop = popout()
    const { urls } = mount(pop.view.document.body)
    const field = pop.view.document.createElement('input')
    pop.view.document.body.append(field)
    paste('https://example.com/clip.mp4', field)
    pop.close()
    expect(urls).toEqual([])
  })
})

describe('pasting', () => {
  test('plays a pasted address on A', () => {
    const { urls } = mount()
    paste('https://example.com/clip.mp4')
    expect(urls).toEqual([['a', 'https://example.com/clip.mp4']])
  })

  test('plays a pasted clip address with a query string on A', () => {
    const { urls } = mount()
    paste(' https://cdn.example.com/reel/Take.WEBM?sig=1 ')
    expect(urls).toEqual([
      ['a', 'https://cdn.example.com/reel/Take.WEBM?sig=1'],
    ])
  })

  test('leaves an address that names no clip alone', () => {
    const { urls } = mount()
    for (const address of [
      'https://example.com/',
      'https://example.com/watch?v=abc',
      'https://example.com/blog/post.html',
      'https://example.com/photo.jpg',
      'ftp://example.com/clip.mp4',
    ])
      paste(address)
    expect(urls).toEqual([])
  })

  test('leaves a pasted share link to this app alone', () => {
    const { urls } = mount()
    paste(`${window.location.origin}/#set=abc`)
    paste(`${window.location.origin}/clips/demo.mp4`)
    expect(urls).toEqual([])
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
