import { afterEach, describe, expect, it, vi } from 'vitest'

import { RenderEngineReplaced, renderTake } from './render'

const recorder = vi.hoisted(() => ({
  frame: vi.fn(),
  error: vi.fn(() => ''),
  finish: vi.fn(() => Promise.resolve(new Blob())),
  abort: vi.fn(),
}))

const refused = vi.hoisted(() => ({ message: '' }))

vi.mock('./record', () => ({
  startRecording: () =>
    refused.message === ''
      ? Promise.resolve(recorder)
      : Promise.reject(new Error(refused.message)),
}))

function fakeEngine() {
  return {
    isDestroyed: false,
    pauseLoop: vi.fn(() => false),
    resumeLoop: vi.fn(),
    startTake: vi.fn(),
    endTake: vi.fn(),
    pullVideo: vi.fn(() => Promise.resolve()),
    wallRateDecks: vi.fn((): ('a' | 'b')[] => []),
    stepTake: vi.fn(() => true),
  }
}

const canvas = { width: 8, height: 8 } as HTMLCanvasElement

afterEach(() => {
  vi.clearAllMocks()
  refused.message = ''
  vi.unstubAllGlobals()
})

describe('renderTake', () => {
  it('records every frame of a take', async () => {
    const engine = fakeEngine()
    await renderTake(engine, canvas, { frames: 30, fps: 60, seed: 1 })
    expect(engine.stepTake).toHaveBeenCalledTimes(30)
    expect(recorder.frame).toHaveBeenCalledTimes(30)
    expect(recorder.finish).toHaveBeenCalled()
  })

  it('names a deck it cannot step once, not on every frame', async () => {
    const engine = fakeEngine()
    engine.wallRateDecks.mockReturnValue(['b'])
    const onWallRate = vi.fn()
    await renderTake(engine, canvas, {
      frames: 30,
      fps: 60,
      seed: 1,
      onWallRate,
    })
    expect(onWallRate.mock.calls).toEqual([[['b']]])
  })

  it('abandons the take when its engine is destroyed partway', async () => {
    const engine = fakeEngine()
    const take = renderTake(engine, canvas, {
      frames: 30,
      fps: 60,
      seed: 1,
      onFrame: frame => {
        if (frame === 5) engine.isDestroyed = true
      },
    })
    await expect(take).rejects.toBeInstanceOf(RenderEngineReplaced)
    expect(engine.stepTake).toHaveBeenCalledTimes(5)
    expect(recorder.frame).toHaveBeenCalledTimes(5)
    expect(recorder.abort).toHaveBeenCalled()
    expect(recorder.finish).not.toHaveBeenCalled()
  })

  it('hands the loop back when the recorder cannot start', async () => {
    const engine = fakeEngine()
    vi.stubGlobal('requestAnimationFrame', (f: () => void) => setTimeout(f, 0))
    engine.pauseLoop.mockReturnValue(true)
    refused.message = 'no supported H.264 level'
    await expect(
      renderTake(engine, canvas, { frames: 30, fps: 60, seed: 1 }),
    ).rejects.toThrow('no supported H.264 level')
    expect(engine.endTake).toHaveBeenCalled()
    expect(engine.resumeLoop).toHaveBeenCalled()
  })

  it('starts no take on an engine destroyed before it began', async () => {
    const engine = fakeEngine()
    engine.isDestroyed = true
    await expect(
      renderTake(engine, canvas, { frames: 30, fps: 60, seed: 1 }),
    ).rejects.toBeInstanceOf(RenderEngineReplaced)
    expect(engine.startTake).not.toHaveBeenCalled()
    expect(engine.stepTake).not.toHaveBeenCalled()
  })
})
