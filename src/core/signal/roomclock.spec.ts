import { describe, expect, it } from 'vitest'

import { glassClock, playerClock } from './roomclock'

import type { Player } from './roomclock'

const FRAME = 1 / 60

// An element whose clock moves on only every `every` seconds, as Firefox's
// does. `true_` is where the sound has really got to.
const stepped = (every: number, duration = 1000) => {
  const el = {
    currentTime: 0,
    duration,
    loop: true,
    playbackRate: 1,
  } satisfies Player
  return {
    el,
    playTo: (at: number) => {
      el.currentTime = (Math.floor(at / every) * every) % duration
    },
  }
}

describe('playerClock', () => {
  it('runs on from a clock that moves every 43 ms', () => {
    const { el, playTo } = stepped(0.043)
    const clock = playerClock()
    let worst = 0
    for (let n = 0; n < 600; n++) {
      const now = n * FRAME
      playTo(now)
      const at = clock(el, 50 + now, 0)
      if (now > 1) worst = Math.max(worst, Math.abs(at! - now))
    }
    expect(worst).toBeLessThan(0.005)
  })

  it('never steps back while the sound plays', () => {
    const { el, playTo } = stepped(0.043)
    const clock = playerClock()
    let last = -1
    for (let n = 0; n < 600; n++) {
      playTo(n * FRAME)
      const at = clock(el, n * FRAME, 0) ?? last
      expect(at).toBeGreaterThanOrEqual(last)
      last = at
    }
  })

  it('knows no position until the sound moves, or once it has stopped', () => {
    const { el, playTo } = stepped(0.043)
    const clock = playerClock()
    for (let n = 0; n < 30; n++) expect(clock(el, n * FRAME, 0.05)).toBeNull()
    for (let n = 30; n < 60; n++) {
      playTo((n - 29) * FRAME)
      clock(el, n * FRAME, 0)
    }
    expect(clock(el, 1, 0)).not.toBeNull()
    expect(clock(el, 1.5, 0)).toBeNull()
  })

  it('looks ahead of the sound, and behind it before it has been heard', () => {
    const { el, playTo } = stepped(0.01)
    const clock = playerClock()
    playTo(0)
    clock(el, 0, -0.18)
    playTo(0.05)
    expect(clock(el, 0.05, -0.18)).toBeCloseTo(-0.13)
    playTo(0.4)
    expect(clock(el, 0.4, 0.04)).toBeCloseTo(0.44)
  })

  it('carries on round a loop, with the end of it still to be heard', () => {
    const { el, playTo } = stepped(0.01, 2)
    const clock = playerClock()
    const at: number[] = []
    for (let n = 0; n < 150; n++) {
      playTo(n * FRAME)
      const heard = clock(el, n * FRAME, -0.18)
      if (n * FRAME > 2.02 && n * FRAME < 2.15) at.push(heard!)
    }
    for (const t of at) expect(t).toBeGreaterThan(1.8)
    expect(clock(el, 150 * FRAME, -0.18)).toBeCloseTo(0.32, 1)
  })

  it('follows a seek at once', () => {
    const { el, playTo } = stepped(0.01)
    const clock = playerClock()
    for (let n = 0; n < 120; n++) {
      playTo(n * FRAME)
      clock(el, n * FRAME, 0)
    }
    playTo(0.5)
    expect(clock(el, 2, 0)).toBeCloseTo(0.5)
  })
})

describe('glassClock', () => {
  it('sees a frame two refreshes on, whatever the refresh', () => {
    for (const hz of [47.89, 60, 120]) {
      const glass = glassClock()
      let showing = glass.draw()
      for (let n = 0; n < 60; n++) {
        glass.tick(n / hz)
        showing = glass.draw()
      }
      expect(showing.seenIn).toBeCloseTo(2 / hz)
      expect(showing.upFor).toBeCloseTo(1 / hz)
    }
  })

  it('keeps a frame up for as long as the frame lock holds it', () => {
    const glass = glassClock()
    let showing = glass.draw()
    for (let n = 0; n < 60; n++) {
      glass.tick(n * FRAME)
      if (n % 2 === 0) showing = glass.draw()
    }
    expect(showing.seenIn).toBeCloseTo(2 * FRAME)
    expect(showing.upFor).toBeCloseTo(2 * FRAME)
  })

  it('waits for a GPU that is slower than the screen', () => {
    const glass = glassClock()
    for (let n = 0; n < 60; n++) {
      glass.tick(n * FRAME)
      glass.done(n % 7 === 0 ? 0.2 : 0.045)
    }
    expect(glass.draw().seenIn).toBeCloseTo(0.045 + FRAME)
    for (let n = 0; n < 20; n++) glass.done(0.005)
    expect(glass.draw().seenIn).toBeCloseTo(2 * FRAME)
  })

  it('sees frames no later when the page is too slow for most of them', () => {
    const glass = glassClock()
    let showing = glass.draw()
    let at = 0
    for (let n = 0; n < 60; n++) {
      at += n % 4 === 0 ? 1 : 2
      glass.tick(at * FRAME)
      showing = glass.draw()
    }
    expect(showing.seenIn).toBeCloseTo(2 * FRAME)
    expect(showing.upFor).toBeCloseTo(2 * FRAME)
  })
})
