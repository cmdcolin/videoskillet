import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AudioState } from '../core/signal/audiostate'
import { FakeAudioContext, fakeStream } from './fakeAudio'
import { useAudio } from './useAudio'

type Stream = ReturnType<typeof fakeStream>['stream']

const prompts: {
  grant: (s: Stream) => void
  deny: (e: unknown) => void
}[] = []
let devices: () => Promise<{ kind: string; deviceId: string; label: string }[]>
const unhandled: unknown[] = []
const onUnhandled = (reason: unknown) => unhandled.push(reason)

const ask = () =>
  new Promise<Stream>((grant, deny) => prompts.push({ grant, deny }))

beforeEach(() => {
  prompts.length = 0
  unhandled.length = 0
  devices = () =>
    Promise.resolve([{ kind: 'audioinput', deviceId: 'usb-mic', label: 'USB' }])
  vi.stubGlobal('AudioContext', FakeAudioContext)
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: Object.assign(new EventTarget(), {
      getUserMedia: ask,
      getDisplayMedia: ask,
      enumerateDevices: () => devices(),
    }),
  })
  process.on('unhandledRejection', onUnhandled)
})
afterEach(() => {
  process.off('unhandledRejection', onUnhandled)
  vi.unstubAllGlobals()
})

const mount = () => {
  const audioState = new AudioState()
  const routed: boolean[] = []
  const hook = renderHook(() => useAudio({ audioState }, on => routed.push(on)))
  return { audioState, routed, ...hook }
}

const settle = () =>
  act(async () => {
    await new Promise(r => setTimeout(r, 0))
  })

describe('useAudio, a prompt answered after a later pick', () => {
  it('leaves Video playing when the mic is granted late', async () => {
    const { result, routed, audioState } = mount()
    act(() => result.current.select('mic'))
    act(() => result.current.select('video'))
    const mic = fakeStream()
    prompts[0]?.grant(mic.stream)
    await settle()
    expect(result.current.mode).toBe('video')
    expect(routed.at(-1)).toBe(true)
    expect(audioState.tap()).toBeNull()
    expect(mic.track.readyState).toBe('ended')
  })

  it('leaves the sound off when the mic is granted after Off', async () => {
    const { result, audioState } = mount()
    act(() => result.current.select('mic'))
    act(() => result.current.select('off'))
    const mic = fakeStream()
    prompts[0]?.grant(mic.stream)
    await settle()
    expect(result.current.mode).toBe('off')
    expect(audioState.tap()).toBeNull()
    expect(mic.track.readyState).toBe('ended')
  })

  it('shows no error when the mic is refused after Off', async () => {
    const { result } = mount()
    act(() => result.current.select('mic'))
    act(() => result.current.select('off'))
    prompts[0]?.deny(new DOMException('denied', 'NotAllowedError'))
    await settle()
    expect(result.current.error).toBeNull()
  })

  it('keeps the later of two mics', async () => {
    const { result } = mount()
    act(() => result.current.pickMic('first'))
    act(() => result.current.pickMic('second'))
    const first = fakeStream('first')
    const second = fakeStream('second')
    prompts[1]?.grant(second.stream)
    await settle()
    prompts[0]?.grant(first.stream)
    await settle()
    expect(result.current.micId).toBe('second')
    expect(first.track.readyState).toBe('ended')
    expect(second.track.readyState).toBe('live')
  })

  it('leaves the sound off when a share is granted after Off', async () => {
    const { result, audioState } = mount()
    act(() => result.current.select('system'))
    act(() => result.current.select('off'))
    const share = fakeStream()
    prompts[0]?.grant(share.stream)
    await settle()
    expect(result.current.mode).toBe('off')
    expect(audioState.tap()).toBeNull()
    expect(share.track.readyState).toBe('ended')
  })
})

describe('useAudio, the device list', () => {
  it('keeps the mic on and the list as it was when listing devices fails', async () => {
    const { result } = mount()
    act(() => result.current.select('mic'))
    prompts[0]?.grant(fakeStream().stream)
    await settle()
    expect(result.current.mics).toEqual([{ id: 'usb-mic', label: 'USB' }])

    devices = () => Promise.reject(new DOMException('no', 'NotAllowedError'))
    act(() => result.current.select('mic'))
    prompts[1]?.grant(fakeStream().stream)
    await settle()
    expect(unhandled).toEqual([])
    expect(result.current.mode).toBe('mic')
    expect(result.current.error).toBeNull()
    expect(result.current.mics).toEqual([{ id: 'usb-mic', label: 'USB' }])
  })
})

describe('useAudio, a mic that goes away', () => {
  it('turns the sound off when the mic is unplugged', async () => {
    const { result, audioState } = mount()
    act(() => result.current.select('mic'))
    const mic = fakeStream()
    prompts[0]?.grant(mic.stream)
    await settle()
    act(() => {
      mic.track.dispatchEvent(new Event('ended'))
    })
    expect(result.current.mode).toBe('off')
    expect(audioState.active).toBe(false)
  })

  it('ignores the end of a mic it has already let go of', async () => {
    const { result } = mount()
    act(() => result.current.select('mic'))
    const mic = fakeStream()
    prompts[0]?.grant(mic.stream)
    await settle()
    act(() => result.current.select('video'))
    act(() => {
      mic.track.dispatchEvent(new Event('ended'))
    })
    expect(result.current.mode).toBe('video')
  })

  it('lists a mic plugged in later', async () => {
    const { result } = mount()
    act(() => result.current.select('mic'))
    prompts[0]?.grant(fakeStream().stream)
    await settle()
    devices = () =>
      Promise.resolve([
        { kind: 'audioinput', deviceId: 'usb-mic', label: 'USB' },
        { kind: 'audioinput', deviceId: 'desk-mic', label: 'Desk' },
      ])
    navigator.mediaDevices.dispatchEvent(new Event('devicechange'))
    await settle()
    expect(result.current.mics.map(m => m.id)).toEqual(['usb-mic', 'desk-mic'])
  })

  it('stops listening for devices when it unmounts', () => {
    const remove = vi.spyOn(navigator.mediaDevices, 'removeEventListener')
    const { unmount } = mount()
    unmount()
    expect(remove).toHaveBeenCalledWith('devicechange', expect.any(Function))
  })
})
