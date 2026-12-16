import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { EARS_AT_REST } from '../aerial'
import { aimed, PIRATE_START, PIRATE_TOWER, STATION_TOWER } from '../cochannel'
import { fakeEngine, storyProps } from '../fakeEngine'
import { PiratePanel } from './pirate'

import type { Ears } from '../aerial'
import type * as Broadcast from '../broadcast'
import type { Picture } from '../useLabEngine'

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'

const broadcast = vi.hoisted(() => ({ second: [] as number[] }))

vi.mock('../broadcast', async importOriginal => ({
  ...(await importOriginal<typeof Broadcast>()),
  useBroadcast: () => {},
  useSecondPicture: (_engine: unknown, channel: number) => {
    broadcast.second.push(channel)
  },
}))

afterEach(() => {
  cleanup()
  location.hash = ''
  broadcast.second = []
})

const open = (ears: Ears = EARS_AT_REST, own: Picture | null = null) => {
  const engine = fakeEngine()
  const props = (at: Ears) => storyProps(engine, { ears: at, own })
  const view = render(<PiratePanel {...props(ears)} />)
  return {
    engine,
    aim: (at: Ears) => view.rerender(<PiratePanel {...props(at)} />),
  }
}

describe('the pirate on your channel', () => {
  test('opens with the pirate a little weaker than the station at the house', () => {
    const { engine } = open()
    const shown = engine.getControls()
    expect(shown.rfCochannel).toBeCloseTo(
      aimed(EARS_AT_REST, PIRATE_START).rfCochannel,
    )
    expect(shown.rfCochannel).toBeGreaterThan(0.2)
    expect(shown.rfCochannel).toBeLessThan(1)
    expect(broadcast.second).toContain(13)
  })

  test('drops the pirate out of reach when the ears face the station', () => {
    const { engine, aim } = open()
    act(() => aim(STATION_TOWER))
    expect(engine.getControls().rfCochannel).toBeLessThan(0.01)
  })

  test('hands the channel to the pirate when the ears face its tower', () => {
    const { engine, aim } = open()
    act(() => aim(PIRATE_TOWER))
    expect(engine.getControls().rfCochannel).toBeGreaterThan(5)
  })

  test('weakens the pirate as its tower moves away', () => {
    const { engine } = open()
    const before = engine.getControls().rfCochannel
    const tower = screen.getByRole('slider', {
      name: 'pirate transmitter’s distance',
    })
    fireEvent.keyDown(tower, { key: 'ArrowRight' })
    expect(engine.getControls().rfCochannel).toBeLessThan(before)
    expect(engine.getControls().rfCochannel).toBeCloseTo(before / 1.15 ** 2)
  })

  test('moves the carrier offset that sets the beat', () => {
    const { engine } = open()
    const spike = screen.getByRole('slider', {
      name: 'pirate carrier’s offset',
    })
    fireEvent.keyDown(spike, { key: 'ArrowRight' })
    expect(engine.getControls().rfCochannelKHz).toBe(0.46)
  })

  test('sends your own picture from the pirate in place of the film', () => {
    const el = document.createElement('video')
    const { engine } = open(EARS_AT_REST, { kind: 'video', el })
    expect(engine.setVideoSourceB).toHaveBeenCalledWith(el)
    expect(broadcast.second).toEqual([])
  })
})

describe('the standalone pirate example', () => {
  test('opens where the story opens with the ears at rest', () => {
    const html = readFileSync(
      join(process.cwd(), 'public/lab/examples/pirate.html'),
      'utf8',
    )
    const script = html.slice(html.indexOf('<script type="module">'))
    const data = script.slice(
      script.indexOf('\n', script.search(/from\s+'/)),
      script.indexOf("const canvas = document.getElementById('screen')"),
    )
    const start = JSON.parse(
      String(runInNewContext(`${data}\nJSON.stringify(START)`, {})),
    ) as Record<string, number>
    const story = aimed(EARS_AT_REST, PIRATE_START)
    for (const [key, value] of Object.entries(start))
      expect(value, key).toBeCloseTo(story[key as keyof typeof story], 9)
  })
})
