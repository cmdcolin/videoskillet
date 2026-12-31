import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { compileAll } from './compileorder'
import { PAUSE_MS, gpuPaused, recordGpuLoss } from './gpulosses'
import { trace } from './trace'

const SHADERS = [
  ['a', ''],
  ['b', ''],
  ['c', ''],
] as const

const never = new Promise<unknown>(() => {})

const browser = (userAgent: string) => {
  vi.stubGlobal('navigator', { userAgent })
}

const lastLine = () => trace.live().at(-1)

beforeEach(() => {
  const cells = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => cells.get(k) ?? null,
    setItem: (k: string, v: string) => cells.set(k, v),
  })
  browser('Chrome/137.0.0.0')
})
afterEach(() => {
  vi.unstubAllGlobals()
})

// The most shaders compiling at one moment.
const widest = async (dropAt?: string) => {
  let now = 0
  let most = 0
  const made = await compileAll(never, SHADERS, async label => {
    now += 1
    most = Math.max(most, now)
    await new Promise(r => setTimeout(r, 0))
    now -= 1
    return {
      built: label.toUpperCase(),
      dropped: dropAt !== undefined && label >= dropAt,
    }
  })
  return { most, made }
}

describe('compileAll', () => {
  it('compiles every shader at once', async () => {
    const { most, made } = await widest()
    expect(most).toBe(3)
    expect([...made]).toEqual([
      ['a', 'A'],
      ['b', 'B'],
      ['c', 'C'],
    ])
    expect(lastLine()).toContain('compiled|3 all at once')
  })

  it('compiles in turn after a loss, and names the shader it stopped on', async () => {
    await widest('a')
    expect(lastLine()).toContain('compileLost|0/3 all at once')
    expect((await widest('b')).most).toBe(1)
    expect(lastLine()).toMatch(/compileLost\|1\/3 one at a time .*next b c$/)
  })

  it('takes a device that reports itself lost as a loss', async () => {
    await compileAll(Promise.resolve(), SHADERS, async label => {
      await new Promise(r => setTimeout(r, 0))
      return { built: label, dropped: false }
    })
    expect(lastLine()).toContain('compileLost|0/3')
  })

  it('goes back to all at once when the browser updates', async () => {
    await widest('a')
    browser('Chrome/160.0.0.0')
    expect((await widest()).most).toBe(3)
  })
})

describe('gpuPaused', () => {
  it('lasts from the second loss until the first is two minutes old', () => {
    recordGpuLoss(1_000_000)
    expect(gpuPaused(1_000_000)).toBe(false)
    recordGpuLoss(1_004_000)
    expect(gpuPaused(1_004_000)).toBe(true)
    expect(gpuPaused(1_000_000 + PAUSE_MS - 1)).toBe(true)
    expect(gpuPaused(1_000_000 + PAUSE_MS)).toBe(false)
  })

  it('counts a loss two tabs saw once', () => {
    recordGpuLoss(1_000_000)
    recordGpuLoss(1_000_200)
    expect(gpuPaused(1_000_200)).toBe(false)
    recordGpuLoss(1_000_700)
    expect(gpuPaused(1_000_700)).toBe(true)
  })
})
