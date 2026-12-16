import { describe, expect, it } from 'vitest'

import demos from '../../demos.json'
import { DEFAULT_CONTROLS } from '../core/controls'
import { PRESET_BY_NAME } from '../ui/presets'
import { readLink, writeLink } from './link'
import { MIX_SHELF } from './looks'

import type { CamLink } from './link'

const BLANK = {
  base: null,
  look: null,
  layers: {},
  tweaks: {},
  hue: null,
  mix: null,
}
const roundTrip = (link: CamLink) =>
  readLink(`?${writeLink(link, link.b).toString()}`)

describe('a camera link', () => {
  it('carries a look with its strength, its stack, its knobs and B', () => {
    const link: CamLink = {
      ...BLANK,
      look: { name: 'pictureSearch', strength: 0.6, rolled: false },
      layers: { trackingBand: 0.42 },
      tweaks: { fbMix: 0.3 },
      mix: { mode: 'wipe', fader: 0.25 },
      b: 'tv static',
    }
    expect(roundTrip(link)).toEqual(link)
  })

  it('opens a rolled look as the named look it is', () => {
    const got = roundTrip({
      ...BLANK,
      look: { name: 'runaway', strength: 1, rolled: true },
      b: null,
    })
    expect(got?.look).toEqual({ name: 'runaway', strength: 1, rolled: false })
  })

  it('is empty for the camera as it comes', () => {
    expect(writeLink(BLANK, 'bars').size).toBe(0)
    expect(readLink('')).toBeNull()
  })

  it('carries a pattern dissolved in under normal', () => {
    const link: CamLink = {
      ...BLANK,
      mix: { mode: 'dissolve', fader: 0.5 },
      b: 'bars',
    }
    expect(roundTrip(link)).toMatchObject({
      look: null,
      b: 'bars',
      mix: link.mix,
    })
  })

  it("carries where a tap aimed the look's key", () => {
    const link: CamLink = {
      ...BLANK,
      look: { name: 'pictureSearch', strength: 1, rolled: false },
      hue: 120,
      b: null,
    }
    expect(roundTrip(link)?.hue).toBe(120)
  })

  it('leaves out a look that sets the mixer when B cannot go in the link', () => {
    const mixLook = MIX_SHELF.looks[0] ?? ''
    const q = writeLink(
      {
        ...BLANK,
        look: { name: mixLook, strength: 1, rolled: false },
        layers: { pictureSearch: 0.5 },
      },
      null,
    )
    expect(q.get('look')).toBeNull()
    expect(q.get('stack')).toBe('pictureSearch:0.5')
  })

  it('leaves out the knobs only a left-out look moves', () => {
    const mixLook = MIX_SHELF.looks[0] ?? ''
    const own = Object.keys(PRESET_BY_NAME.get(mixLook)?.patch ?? {}).find(
      k => !(k in (PRESET_BY_NAME.get('pictureSearch')?.patch ?? {})),
    )
    if (own === undefined)
      throw new Error(`${mixLook} moves no knob of its own`)
    const q = writeLink(
      {
        ...BLANK,
        look: { name: mixLook, strength: 1, rolled: false },
        layers: { pictureSearch: 0.5 },
        tweaks: { [own]: 0.25, capNoiseIre: 0.1 },
      },
      null,
    )
    expect(q.get('tweak')).not.toContain(`${own}:`)
    expect(q.get('tweak')).toContain('capNoiseIre:0.1')
  })

  it('drops a name that is no preset, and a mix look while B is empty', () => {
    const mixLook = MIX_SHELF.looks[0]
    const got = readLink(`?look=noSuchLook&stack=${mixLook}:0.5,runaway:2`)
    expect(got?.look).toBeNull()
    expect(got?.layers).toEqual({ runaway: 1 })
    expect(readLink(`?look=${mixLook}&srcb=bars`)?.look?.name).toBe(mixLook)
  })

  it('carries a stack with no look under it', () => {
    const mixLook = MIX_SHELF.looks[0]
    const opened = readLink(`?look=${mixLook}&stack=runaway`)
    expect(opened?.look).toBeNull()
    expect(opened?.layers).toEqual({ runaway: 1 })
    expect(roundTrip({ ...BLANK, layers: { runaway: 0.5 }, b: null })).toEqual({
      ...BLANK,
      layers: { runaway: 0.5 },
      b: null,
    })
  })

  it('opens every gallery demo as a board, with its pattern on B', () => {
    for (const demo of demos.filter(d => d.gallery)) {
      const got = readLink(`?${demo.query.slice(1)}&name=x`)
      expect(got?.base, demo.name).not.toBeNull()
      expect(got?.base?.name).toBe('x')
    }
    const chaos = demos.find(d => d.name.startsWith('Chaos'))
    expect(readLink(chaos?.query ?? '')?.b).toBe('tv static')
  })

  it('carries a linked board and the knobs moved on it', () => {
    const link: CamLink = {
      ...BLANK,
      base: {
        name: 'Laser duck',
        controls: { ...DEFAULT_CONTROLS, fbMix: 0.5 },
        mod: [],
      },
      tweaks: { fbGain: 0.9 },
      b: null,
    }
    const got = roundTrip(link)
    expect(got?.base?.name).toBe('Laser duck')
    expect(got?.base?.controls.fbMix).toBe(0.5)
    expect(got?.base?.controls.fbGain).toBe(0.9)
  })

  it('ignores a packed board whose seal does not match', () => {
    const p = writeLink(
      {
        ...BLANK,
        base: {
          name: 'x',
          controls: { ...DEFAULT_CONTROLS, fbMix: 0.5 },
          mod: [],
        },
      },
      null,
    ).get('p')
    expect(readLink(`?p=${p?.slice(0, -2)}`)).toBeNull()
  })
})
