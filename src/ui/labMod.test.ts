import { describe, expect, test } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { ModState } from '../core/signal/modstate'
import { appLink } from '../lab/appLink'
import { asRoutings } from '../lab/cycle'
import { movingIn } from '../lab/stories/keySpins'
import { SLIDER_BY_KEY } from './controls'
import { labNotice } from './labMod'
import { parseSessionParams, writeSessionParams } from './urlParams'

import type { ModSlot } from '../core/controls'
import type { Axle, Axles } from '../lab/cycle'

const opened = (slots: readonly ModSlot[]) =>
  parseSessionParams(
    new URL(
      appLink(
        { ...DEFAULT_CONTROLS, noiseIre: 9 },
        'https://example.test/lab/',
        slots,
      ),
    ).hash.slice(1),
  )

const gain = SLIDER_BY_KEY.get('chromaGain')!
const noise = SLIDER_BY_KEY.get('noiseIre')!

test("opens the lab's modulation as the app's own routings", () => {
  const { controls, mod } = opened([
    {
      id: 1003,
      source: 'sine',
      rateHz: 0.5,
      depth: 0.5,
      target: 'chromaGain',
      min: gain.min,
      max: gain.min + (gain.max - gain.min) / 2,
    },
    {
      id: 2001,
      source: 'sine',
      rateHz: 0.2,
      depth: 0.4,
      target: 'bayDepth1',
      bay: { slot: 1003, field: 'depth' },
      min: 0,
      max: 1,
    },
  ])
  expect(controls).toEqual({ noiseIre: 9 })
  expect(mod).toEqual([
    { target: 'chromaGain', source: 'sine', rateHz: 0.5, depth: 0.25 },
    { target: 'bayDepth1', source: 'sine', rateHz: 0.2, depth: 0.4 },
  ])
})

test('drops a wire onto a slot the app cannot hold, and renumbers the rest', () => {
  const { mod } = opened([
    {
      id: 1000,
      source: 'sine',
      rateHz: 1,
      depth: 1,
      target: 'bayDepth1',
      bay: { slot: 999, field: 'depth' },
      min: 0,
      max: 1,
    },
    {
      id: 1001,
      source: 'sine',
      rateHz: 1,
      depth: 0.1,
      target: 'noiseIre',
      min: noise.min,
      max: noise.max,
    },
    {
      id: 1002,
      source: 'sine',
      rateHz: 2,
      depth: 0.3,
      target: 'bayRate1',
      bay: { slot: 1001, field: 'rate' },
      min: 0,
      max: 1,
    },
  ])
  expect(mod?.map(m => m.target)).toEqual(['noiseIre', 'bayRate1'])
})

test('ignores a slot it cannot read', () => {
  expect(
    parseSessionParams('labmod=1:noiseIre:nonsense:1:1:0:1,2:noiseIre').mod,
  ).toEqual([])
})

test('writes mod in place of labmod once the session is running', () => {
  const { mod } = opened([
    {
      id: 1,
      source: 'sine',
      rateHz: 1,
      depth: 0.5,
      target: 'noiseIre',
      min: noise.min,
      max: noise.max,
    },
  ])
  const q = writeSessionParams(
    new URLSearchParams('labmod=1:noiseIre:sine:1:0.5:0:20'),
    {
      controls: DEFAULT_CONTROLS,
      mod: mod!,
      sourceMode: 'bars',
      sourceBMode: 'bars',
      ytUrlA: '',
      ytUrlB: '',
      urlA: '',
      urlB: '',
      imgUrlA: '',
      imgUrlB: '',
      teletypeA: { text: '', crawl: false, boil: false, garble: false },
      teletypeB: { text: '', crawl: false, boil: false, garble: false },
      caption: '',
      speedA: 1,
      speedB: 1,
      reverb: 0.3,
      dry: 1,
      cueA: null,
      cueB: null,
    },
    'named',
  )
  expect(q.has('labmod')).toBe(false)
  expect(q.get('mod')).toMatch(/^noiseIre:sine:1:/)
})

test('says in one line what stayed in the lab', () => {
  expect(labNotice('set=noiseIre:9')).toBe('')
  expect(labNotice('labmissed=beat,b')).toBe(
    'Left in the lab: the beat and your picture on B.',
  )
  expect(
    labNotice(
      'labmissed=a&labmod=1:noiseIre:sine:1:0.5:0:20,2:nothing:sine:1:1:0:1',
    ),
  ).toBe('Left in the lab: your picture on A and 1 moving control.')
})

test('reads only its own words out of a link', () => {
  expect(labNotice('labmissed=<b>hi</b>,__proto__,constructor')).toBe('')
})

test('leaves a kick that lowers its control in the lab, since the app would raise it', () => {
  const link = (source: string, depth: number) =>
    `set=noiseIre:9&labmod=1:noiseIre:${source}:1:${depth}:${noise.min}:${noise.max}`
  expect(parseSessionParams(link('hit', -0.5)).mod ?? []).toEqual([])
  expect(labNotice(link('hit', -0.5))).toBe(
    'Left in the lab: 1 moving control.',
  )
  const routed = (source: string, depth: number) =>
    parseSessionParams(link(source, depth)).mod
  expect(routed('trig', -0.5)).toMatchObject([{ source: 'pull', depth: 0.5 }])
  expect(routed('pull', -0.5)).toMatchObject([{ source: 'pull', depth: 0.5 }])
  expect(routed('sine', -0.5)).toMatchObject([{ source: 'sine', depth: 0.5 }])
})

describe('a colour wheel the lab page is spinning', () => {
  const home = { hue: 252, width: 40, edge: 167 }
  const carried = (slug: string, speed = 1) => {
    const { from, slots } = movingIn(slug, speed, home)!
    return parseSessionParams(
      new URL(
        appLink(
          { ...DEFAULT_CONTROLS, ...from },
          'https://example.test/lab/',
          slots,
        ),
      ).hash.slice(1),
    )
  }

  test('cycle colours comes over as three full turns at one rate, from the backing', () => {
    const { controls, mod } = carried('colours', 2)
    expect(controls).toMatchObject({ bKeyHueDeg: 252 })
    expect(mod).toEqual(
      ['bHueDeg', 'bKeyHueDeg', 'bKeyEdgeHueDeg'].map(target => ({
        target,
        source: 'turn',
        rateHz: 0.5,
        depth: 1,
      })),
    )
  })

  test('rock swings as far in the app as on the page', () => {
    const [rock] = carried('rock').mod!
    expect(rock).toMatchObject({ target: 'bKeyHueDeg', source: 'sine' })
    expect(rock!.depth * 360).toBeCloseTo(55)
  })

  test('open and close runs between the same two widths', () => {
    const { controls, mod } = carried('fan')
    const swing = mod![0]!.depth * 180
    expect(controls.bKeyAcceptDeg! - swing).toBeCloseTo(40)
    expect(controls.bKeyAcceptDeg! + swing).toBeCloseTo(160)
  })

  test('a still wheel carries nothing', () => {
    expect(movingIn('still', 1, home)).toBeNull()
  })
})

describe('a joystick the lab left cycling', () => {
  const across: Axle = { key: 'fbRotateDeg', at: t => -12 + 24 * t }
  const up: Axle = { key: 'fbHaloPx', at: t => 12 + 28 * t }
  const down: Axle = { key: 'cfbLines', at: t => 40 - 80 * t }
  const ring = { x: 0.5, y: 0.5, out: 0.3 }

  // Where the app takes the pad's puck over one lap, as shares of its travel.
  const lapInApp = (axles: Axles) => {
    const { from, slots } = asRoutings([{ ring, axles }])
    const mod = opened(slots).mod!
    const state = new ModState()
    const waves = mod.map(({ source, rateHz }, id) => ({ id, source, rateHz }))
    return Array.from({ length: 360 }, () => {
      const values = state.update(waves, 0, 0)
      const [x = 0, y = 0] = axles.map(({ key, at }, i) => {
        const { min, max } = SLIDER_BY_KEY.get(key)!
        const value = from[key]! + mod[i]!.depth * (max - min) * values[i]!
        return (value - at(0)) / (at(1) - at(0))
      })
      return { x, y }
    })
  }

  test.each([
    ['both axes count up', [across, up]],
    ['the upward one counts down', [across, down]],
    ['the one across counts down', [down, up]],
  ] as const)('goes round the same circle, clockwise, where %s', (_, axles) => {
    const path = lapInApp(axles)
    let turned = 0
    for (const [i, { x, y }] of path.entries()) {
      const out = Math.hypot(x - 0.5, y - 0.5)
      expect(out).toBeGreaterThan(0.24)
      expect(out).toBeLessThan(0.31)
      const next = path[(i + 1) % path.length]!
      turned += (x - 0.5) * (next.y - 0.5) - (y - 0.5) * (next.x - 0.5)
    }
    expect(turned).toBeLessThan(-0.4)
  })

  test('takes the app the same six seconds a lap', () => {
    const { from, slots } = asRoutings([{ ring, axles: [across, down] }])
    expect(from.fbRotateDeg).toBeCloseTo(0)
    expect(from.cfbLines).toBeCloseTo(0)
    for (const { rateHz } of opened(slots).mod!)
      expect(1 / rateHz).toBeCloseTo(6, 2)
  })
})
