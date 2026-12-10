import { describe, expect, it } from 'vitest'

import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../core/controls'
import { ALL_SLIDERS, SLIDER_BY_KEY } from './controls'
import { SYNC_DIVISIONS } from './midi'
import { MOD_SOURCES } from './modSlots'
import { packControls, unpackControls } from './packed'
import {
  PRESETS,
  blendPresets,
  presetControls,
  randomPresetMix,
} from './presets'
import { atCents, atOffset, centreOf } from './vernier'

import type { ControlKey, Controls } from '../core/controls'

const round = (c: Controls): Controls => ({
  ...DEFAULT_CONTROLS,
  ...unpackControls(packControls(c)),
})

// The bytes without the two characters of seal and the '.' in front of them:
// what a link from before the seal carried, and what the vectors below pin.
const unsealed = (packed: string): string => packed.slice(3)

const rolls = (n: number, seed = 12345): Controls[] => {
  let s = seed
  const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32
  return Array.from({ length: n }, () =>
    blendPresets(DEFAULT_CONTROLS, randomPresetMix(true, rand)),
  )
}

// The alphabet the codec writes, so a test can forge a link byte by byte.
const bytesToText = (bytes: number[]): string => {
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
  const varint: number[] = []
  for (let n of bytes) {
    while (n > 0x7f) {
      varint.push((n & 0x7f) | 0x80)
      n >>>= 7
    }
    varint.push(n)
  }
  let out = ''
  for (let i = 0; i < varint.length; i += 3) {
    const n =
      ((varint[i] ?? 0) << 16) |
      ((varint[i + 1] ?? 0) << 8) |
      (varint[i + 2] ?? 0)
    const left = varint.length - i
    out += (B64[(n >> 18) & 63] ?? '') + (B64[(n >> 12) & 63] ?? '')
    if (left > 1) out += B64[(n >> 6) & 63] ?? ''
    if (left > 2) out += B64[n & 63] ?? ''
  }
  return out
}

describe('the wire numbers', () => {
  it('gives every control exactly one, and no two the same', () => {
    expect(ALL_SLIDERS.map(s => s.key).toSorted()).toEqual(
      [...CONTROL_KEYS].toSorted(),
    )
    const ids = ALL_SLIDERS.map(s => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.filter(n => !Number.isInteger(n) || n < 0)).toEqual([])
  })

  // What this cannot check is the rule that matters — that a number already
  // published never changes — because the only record of what was published is
  // the links themselves. The golden vectors at the foot of this file are that
  // record: they are literal bytes, so renumbering any control they name fails
  // here rather than in someone's bookmark.
  it('leaves the retired numbers unused rather than filling them in', () => {
    const ids = new Set(ALL_SLIDERS.map(s => s.id))
    // The fourteen the tape delay loop had, and the gap it left behind.
    for (let n = 155; n <= 168; n++) expect(ids.has(n)).toBe(false)
    // The deck display's continuous size and its green letters.
    expect(ids.has(299)).toBe(false)
    expect(ids.has(305)).toBe(false)
  })
})

describe('a look as bytes', () => {
  it('survives the round trip', () => {
    const look: Controls = {
      ...DEFAULT_CONTROLS,
      noiseIre: 7.5,
      hHold: 0.2,
      bendShape: 3,
      scDetuneKHz: 3.879,
      chromaGain: 1.79,
      invert: 1,
    }
    expect(round(look)).toEqual(look)
  })

  it('carries every preset exactly', () => {
    for (const preset of PRESETS) {
      const look = presetControls(preset.patch)
      expect({ preset: preset.name, look: round(look) }).toEqual({
        preset: preset.name,
        look,
      })
    }
  })

  it('carries a rolled look exactly', () => {
    for (const [i, look] of rolls(20).entries()) {
      expect({ roll: i, look: round(look) }).toEqual({ roll: i, look })
    }
  })

  it('carries a trim the vernier card left between two notches', () => {
    // The card moves a control in hundredths of its step (vernier.ts), which is
    // finer than the notch grid the wire counts in — so the value comes back
    // through the odd branch of the encoding rather than rounded onto a notch.
    const span = SLIDER_BY_KEY.get('fbZoom')!
    const trimmed = atCents(span, 1.064, -37)
    expect(trimmed).not.toBe(1.064)
    expect(round({ ...DEFAULT_CONTROLS, fbZoom: trimmed }).fbZoom).toBe(trimmed)
  })

  it('carries a ghost delay the window card left between two notches', () => {
    const def = SLIDER_BY_KEY.get('ghostDelayUs')!
    const step =
      def.vernier === undefined || def.vernier === true
        ? def.step
        : (def.vernier.step ?? def.step)
    const w = { ...def, step, span: 0.56 }
    const trimmed = atOffset(w, centreOf(w, 2.4), 13)
    expect(trimmed).toBe(2.413)
    expect(
      round({ ...DEFAULT_CONTROLS, ghostDelayUs: trimmed }).ghostDelayUs,
    ).toBe(trimmed)
  })

  it('only carries what is off default', () => {
    // and a stock look has no bytes to seal, so it is the bare marker
    expect(packControls(DEFAULT_CONTROLS)).toBe('')
    expect(unpackControls('')).toEqual({})
  })

  it('is several times shorter than the same look by name', () => {
    // Against the bare names, before a query string has spent three characters
    // on each separator. Measured over 2000 rolls the margin averages 3.5 and
    // its worst roll is 2.1.
    const ratios = rolls(20, 4242).map(look => {
      const named = CONTROL_KEYS.filter(k => look[k] !== DEFAULT_CONTROLS[k])
        .map(k => `${k}:${look[k]}`)
        .join(',')
      return named.length / packControls(look).length
    })
    for (const r of ratios) expect(r).toBeGreaterThan(2)
    expect(ratios.reduce((a, b) => a + b, 0) / ratios.length).toBeGreaterThan(3)
  })

  it('spends only characters a query string carries as themselves', () => {
    for (const look of rolls(20, 999)) {
      const packed = packControls(look)
      expect(packed).toMatch(/^[A-Za-z0-9\-_.]*$/)
      expect(new URLSearchParams({ p: packed }).toString()).toBe(`p=${packed}`)
    }
  })
})

describe('a link that is not what this build would have written', () => {
  it('reads past a control this build has never heard of', () => {
    // What a link from a newer app looks like here. The order only ever grows
    // at the end, so an unknown control is the last one on the wire — and
    // because every field is a varint the reader steps over it and keeps the
    // rest, rather than the link opening as the default look.
    const look: Controls = { ...DEFAULT_CONTROLS, hHold: 0.2, noiseIre: 7.5 }
    const at = (key: ControlKey) => SLIDER_BY_KEY.get(key)!.id
    const bytes: number[] = []
    let prev = -1
    for (const key of (['hHold', 'noiseIre'] as ControlKey[]).toSorted(
      (a, b) => at(a) - at(b),
    )) {
      const def = SLIDER_BY_KEY.get(key)!
      const notch = Math.round(look[key] / def.step)
      bytes.push(
        at(key) - prev - 1,
        (notch < 0 ? -2 * notch - 1 : 2 * notch) * 2,
      )
      prev = at(key)
    }
    // the forged wire is the encoder's, or the rest of this proves nothing
    expect(bytesToText(bytes)).toBe(unsealed(packControls(look)))
    const past = Math.max(...ALL_SLIDERS.map(d => d.id)) + 1
    bytes.push(past - prev + 2, 9)
    expect(unpackControls(bytesToText(bytes))).toEqual({
      hHold: 0.2,
      noiseIre: 7.5,
    })
  })

  it('decodes junk to nothing rather than to a look', () => {
    expect(unpackControls('!!!!')).toEqual({})
    // a '.' third is the shape of a seal, and junk under one is a bad seal
    expect(unpackControls('....')).toBe(null)
    expect(unpackControls('a.a.')).toEqual({})
    // a varint whose last byte never arrives stops the read where it is
    expect(unpackControls('gA')).toEqual({})
  })

  it('keeps most of an unsealed look out of a link that lost its tail', () => {
    // What a link from before the seal does when cut: the prefix it still has,
    // and every value in it the one that was written.
    const look: Controls = {
      ...DEFAULT_CONTROLS,
      hHold: 0.2,
      noiseIre: 7.5,
      chromaGain: 1.79,
      crtBloom: 0.68,
    }
    const cut = unpackControls(unsealed(packControls(look)).slice(0, 4))
    expect(cut).not.toBe(null)
    expect(Object.keys(cut ?? {}).length).toBeGreaterThan(0)
    for (const [key, v] of Object.entries(cut ?? {})) {
      expect(v).toBe(look[key as ControlKey])
    }
  })

  it('refuses a sealed look that lost its tail or had a character turned', () => {
    const look: Controls = {
      ...DEFAULT_CONTROLS,
      hHold: 0.2,
      noiseIre: 7.5,
      chromaGain: 1.79,
      crtBloom: 0.68,
    }
    const packed = packControls(look)
    expect(unpackControls(packed)).toEqual(unpackControls(unsealed(packed)))
    // Every cut short of the whole, not one: a cut landing on a byte boundary
    // and a field boundary at once decodes to a shorter look that re-packs
    // cleanly, which was the one damage nothing could see before the seal.
    for (let n = 3; n < packed.length; n++) {
      expect({ n, look: unpackControls(packed.slice(0, n)) }).toEqual({
        n,
        look: null,
      })
    }
    const body = unsealed(packed)
    const turned = body.replace(/[A-Za-z]/, ch =>
      ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase(),
    )
    expect(unpackControls(`${packed.slice(0, 3)}${turned}`)).toBe(null)
    // and a seal that is not the one over these bytes is a mismatch too
    expect(unpackControls(`AA.${body}`)).toBe(null)
    // A character the alphabet does not have is the same damage as a turned
    // one and has to read the same. It did not: the base64 read gave up, and
    // giving up answered with the *unsealed* answer — an empty look, which the
    // app opens on the default picture with nothing said. So whether a mangled
    // link was refused came down to where the mangling landed.
    expect(unpackControls(`${packed.slice(0, 4)}!${packed.slice(5)}`)).toBe(
      null,
    )
  })

  // The other direction of the cut above: a link that lost its tail is short of
  // what was written and the seal says so, while one that picked a character up
  // is not, and opens. The full stop of the sentence it was pasted into, the
  // bracket of a markdown link, the next word autolinked along with it.
  it('reads a sealed link that picked up a character on the way', () => {
    const look: Controls = { ...DEFAULT_CONTROLS, hHold: 0.2, noiseIre: 7.5 }
    const packed = packControls(look)
    for (const tail of ['.', ')', '>', ' and the grade'])
      expect(unpackControls(`${packed}${tail}`)).toEqual(unpackControls(packed))
  })

  it('reads a link padded the way another encoder would pad it', () => {
    const look: Controls = { ...DEFAULT_CONTROLS, hHold: 0.2, noiseIre: 7.5 }
    const packed = packControls(look)
    expect(unpackControls(`${packed}==`)).toEqual(unpackControls(packed))
    expect(
      unpackControls(packed.replace(/-/g, '+').replace(/_/g, '/')),
    ).toEqual(unpackControls(packed))
  })

  it('pulls a hand-edited value back onto the control', () => {
    // The safety property `parseSet` documents: `frameLock:0` gives the render
    // loop a divisor it cannot use, and a link must not be able to counterfeit
    // the lost rendering step in ADR 0004. Every value comes back through
    // `snapToStep`, so an index past the end of the travel lands on the rail.
    const def = SLIDER_BY_KEY.get('frameLock')!
    const at = SLIDER_BY_KEY.get('frameLock')!.id
    expect(unpackControls(bytesToText([at, 9999 * 2 * 2]))).toEqual({
      frameLock: def.max,
    })
    // and the other rail, which a count from zero can now reach
    expect(unpackControls(bytesToText([at, 9999 * 2 * 2 - 2]))).toEqual({
      frameLock: def.min,
    })
  })
})

// What a shared link is worth is whether it still opens the picture it was
// copied from, and nothing in a packed one is legible enough for a reader to
// notice that it has stopped. The name a link carries is an index and its value
// is a count of steps, so the two edits that would quietly redecode every link
// ever made are reordering URL_KEY_ORDER and changing a control's `step`.
//
// Neither is forbidden. Both are made loud here: these vectors are the format
// itself, written in physical units on one side and bytes on the other, so an
// edit that moves them fails the build with the control named rather than
// shipping and being discovered by somebody whose link opened wrong.
//
// Deliberately not built from a preset — a preset is content and gets retuned,
// and a golden vector that fails when somebody dials in more noise is one that
// gets updated without being read.
describe('the format, pinned', () => {
  const look: Controls = {
    ...DEFAULT_CONTROLS,
    noiseIre: 9,
    hHold: 0.2,
    cfbGain: -0.57,
    bendShape: 3,
    scDetuneKHz: 3.879,
  }

  it('writes these bytes for this look', () => {
    expect(packControls(look)).toBe('9K.HZx5BFAEDCboAj_iAQ')
  })

  it('reads that look back out of those bytes, sealed or not', () => {
    expect(unpackControls('9K.HZx5BFAEDCboAj_iAQ')).toEqual(
      unpackControls('HZx5BFAEDCboAj_iAQ'),
    )
    expect(unpackControls('HZx5BFAEDCboAj_iAQ')).toEqual({
      noiseIre: 9,
      hHold: 0.2,
      cfbGain: -0.57,
      bendShape: 3,
      scDetuneKHz: 3.879,
    })
  })

  // The invariant behind the whole thing: what goes on the wire is the value in
  // units of `step`, and nothing else about the control's travel. That is why
  // widening a range — which this codebase does, and which `redline` is the
  // record of — leaves every existing link reading as it always did.
  it('counts steps from zero, so a control range is not part of the wire', () => {
    for (const [key, value] of [
      ['noiseIre', 9],
      ['cfbGain', -0.57],
      ['tintDeg', -45],
      ['crtGamma', 2.85],
    ] as const) {
      const def = SLIDER_BY_KEY.get(key)!
      const n = Math.round(value / def.step)
      expect(
        unsealed(packControls({ ...DEFAULT_CONTROLS, [key]: value })),
      ).toBe(
        bytesToText([
          SLIDER_BY_KEY.get(key)!.id,
          (n < 0 ? -2 * n - 1 : 2 * n) * 2,
        ]),
      )
    }
  })
})

// Everything a link's meaning rests on that is not in the link, written down
// once where a change to it has to be made by hand. The vectors above pin five
// controls; this pins all of them, and the two lists `?mod=` reads by position.
//
// Each column is a way an existing link redecodes without a word: a moved
// wire number sends the value to another control, a changed step rescales it,
// a changed default is what every link that left the control at stock now
// gets, a reordered choices list renames the mode an index picks, and a
// division inserted ahead of another moves every routing locked to a beat.
// None of these edits is forbidden. Updating the file is how one is admitted,
// and the diff names the control and says what the links carrying it will do.
//
//   npx vitest run src/ui/packed.test.ts -u
describe('the wire schema', () => {
  it('is the one on file', async () => {
    const controls = ALL_SLIDERS.toSorted((x, y) => x.id - y.id).map(
      s =>
        `${s.id} ${s.key} step=${s.step} default=${DEFAULT_CONTROLS[s.key]}${
          s.choices === undefined ? '' : ` choices=${s.choices.join('|')}`
        }`,
    )
    const text = [
      '# wire number, control, step, default, choices — see packed.test.ts',
      ...controls,
      '',
      `# ?mod= sources, by name`,
      ...MOD_SOURCES.map(s => s.value),
      '',
      `# ?mod= beat divisions, by index`,
      ...SYNC_DIVISIONS.map((d, i) => `${i} ${d.label} beats=${d.beats}`),
      '',
    ].join('\n')
    await expect(text).toMatchFileSnapshot('./packed.golden.txt')
  })
})
