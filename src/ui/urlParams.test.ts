import { describe, expect, it } from 'vitest'

import { CONTROL_KEYS, DEFAULT_CONTROLS, LANDING_LOOK } from '../core/controls'
import { HOME_SOURCE, SOURCE_B_MODES, SOURCE_MODES } from '../sources/modes'
import { TELETYPE_DEFAULT, TELETYPE_MAX } from '../sources/teletype'
import { ALL_SLIDERS, sliderFor } from './controls'
import { mutate } from './mutate'
import { packControls } from './packed'
import { PRESETS, presetControls } from './presets'
import { SNOW_MAX_SECONDS, SNOW_SECONDS } from './snow'
import {
  DRY_DEFAULT,
  REVERB_DEFAULT,
  SPEED_DEFAULT,
  SPEED_MAX,
  SPEED_MIN,
  parseSessionParams,
  unknownSetKeys,
  urlName,
  writeProfileParams,
  writeSessionParams,
} from './urlParams'

import type { ControlKey } from '../core/controls'
import type { SessionState } from './urlParams'

const vhs = PRESETS.find(p => p.name === 'vhs')

describe('session params', () => {
  it('lands a bare load on the landing look', () => {
    const p = parseSessionParams('')
    expect(p.controls).toEqual(LANDING_LOOK)
    expect(p.src).toBe(null)
    expect(p.vapor).toEqual({
      speedA: SPEED_DEFAULT,
      speedB: SPEED_DEFAULT,
      reverb: REVERB_DEFAULT,
      dry: DRY_DEFAULT,
    })
  })

  it('keeps a shared link clean of the landing look', () => {
    // ?set omits controls sitting at their default, so folding B in here would
    // dirty the very look the link was made to reproduce.
    expect(parseSessionParams('?set=noiseIre:9').controls).toEqual({
      noiseIre: 9,
    })
    expect(parseSessionParams('?preset=vhs').controls.bGain).toBe(
      DEFAULT_CONTROLS.bGain,
    )
  })

  it('reads the burst a link opens on', () => {
    expect(parseSessionParams('').snow).toBe(null)
    expect(parseSessionParams('?snow').snow).toBe(SNOW_SECONDS)
    expect(parseSessionParams('?snow=3').snow).toBe(3)
    // A link is untrusted input, and this one drives an envelope.
    expect(parseSessionParams('?snow=1e9').snow).toBe(SNOW_MAX_SECONDS)
  })

  it('layers ?set over the named preset, not under it', () => {
    const p = parseSessionParams('?preset=vhs&set=noiseIre:9')
    expect(vhs).toBeDefined()
    expect(p.controls.noiseIre).toBe(9)
    // the rest of the preset survives the override
    expect(p.controls.colorUnderMix).toBe(vhs?.patch.colorUnderMix)
    // and a preset resets what it does not name, so its absent keys are default
    expect(p.controls.crtBloom).toBe(DEFAULT_CONTROLS.crtBloom)
  })

  it('clamps a hand-edited ?set to the control it names', () => {
    // Not tidiness: `frameLock:-1` reaches the render loop as a divisor of 0,
    // `lockPhase % 0` is NaN, and the picture freezes on frame 0 — which is the
    // signature docs/adr/0004 teaches people to read as a lost rendering step
    // rather than as anything in the app. Verified in the browser before this
    // was written: frameNo 0 -> 0 across five seconds, against 39 -> 89 at
    // stock. A link must not be able to counterfeit that.
    const lock = sliderFor('frameLock')
    expect(parseSessionParams('?set=frameLock:-1').controls.frameLock).toBe(
      lock.min,
    )
    expect(parseSessionParams('?set=frameLock:99').controls.frameLock).toBe(
      lock.max,
    )
    // Every control, so a range added or retuned cannot leave one unguarded.
    const wild = CONTROL_KEYS.map(k => `${k}:-9999,${k}:9999`).join(',')
    for (const [key, value] of Object.entries(
      parseSessionParams(`?set=${wild}`).controls,
    )) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Object.entries widens to string; the keys are the ones just written
      const def = sliderFor(key as ControlKey)
      expect(value).toBeGreaterThanOrEqual(def.min)
      expect(value).toBeLessThanOrEqual(def.max)
    }
  })

  it('labels a url it cannot parse with the url itself', () => {
    // `new URL` throws on a few strings even with a base, and urlName is called
    // straight from restoreSession — a throw there abandons the vaporwave
    // settings, the YouTube params and the stash reopen behind it.
    expect(urlName('http://')).toBe('http://')
    expect(urlName('https://example.com/a/b/clip%20one.mp4')).toBe(
      'clip one.mp4',
    )
  })

  it('asks for nothing when the named preset is gone', () => {
    // A link outliving a retired preset asked for that preset. Falling back to
    // the landing look would silently hand it a different picture instead.
    expect(parseSessionParams('?preset=no-such-preset').controls).toEqual({})
  })

  it('asks for a roll, and keeps the landing look out of it', () => {
    // The roll itself is applied by the caller; a link asking for one is not a
    // bare load, so the landing look must not land underneath it.
    const p = parseSessionParams('?surprise')
    expect(p.surprise).toBe(true)
    expect(p.controls).toEqual({})
    expect(parseSessionParams('').surprise).toBe(false)
  })

  it('takes a seed for the session\u2019s rolls, and nothing else from it', () => {
    // A seed says where the numbers come from, not what is on the board: a link
    // carrying one alone is still a bare load and still opens on the landing
    // look, which is what every other link that names no controls does.
    const p = parseSessionParams('?seed=1234')
    expect(p.seed).toBe(1234)
    expect(p.controls).toEqual(parseSessionParams('').controls)
    expect(parseSessionParams('').seed).toBe(null)
    expect(parseSessionParams('?seed=banana').seed).toBe(null)
  })

  it('drops control keys it does not recognise', () => {
    const p = parseSessionParams('?set=noiseIre:3,noSuchKnob:5,humAmp:nope')
    expect(p.controls).toEqual({ noiseIre: 3 })
  })

  it('takes only source modes a link can actually name', () => {
    expect(parseSessionParams('?src=tv static').src).toBe('tv static')
    expect(parseSessionParams('?src=webcam').src).toBe('webcam')
    expect(parseSessionParams('?srcb=none').srcb).toBe('none')
    // each deck's home source is what no param means, so a link never names it;
    // file/youtube carry their own url params
    expect(parseSessionParams('?src=portrait').src).toBe(null)
    expect(parseSessionParams('?srcb=bars').srcb).toBe(null)
    expect(parseSessionParams('?src=bars').src).toBe('bars')
    expect(parseSessionParams('?src=file').src).toBe(null)
    // a share grant dies with the page, so a link cannot ask for one back
    expect(parseSessionParams('?src=screen').src).toBe(null)
    expect(parseSessionParams('?srcb=screen').srcb).toBe(null)
    expect(parseSessionParams('?srcb=nonsense').srcb).toBe(null)
  })

  it('falls back on unreadable playback numbers', () => {
    const p = parseSessionParams('?speeda=0.66&speedb=oops&reverb=0.8&dry=nope')
    expect(p.vapor).toEqual({
      speedA: 0.66,
      speedB: SPEED_DEFAULT,
      reverb: 0.8,
      dry: DRY_DEFAULT,
    })
  })

  it('clamps hand-edited playback numbers to their sliders', () => {
    const p = parseSessionParams('?speeda=-1&speedb=100&reverb=7&dry=-2')
    expect(p.vapor).toEqual({
      speedA: SPEED_MIN,
      speedB: SPEED_MAX,
      reverb: 1,
      dry: 0,
    })
  })

  it('reads an empty playback number as absent', () => {
    const p = parseSessionParams('?speeda=&speedb=&reverb=&dry=')
    expect(p.vapor).toEqual({
      speedA: SPEED_DEFAULT,
      speedB: SPEED_DEFAULT,
      reverb: REVERB_DEFAULT,
      dry: DRY_DEFAULT,
    })
  })

  it('drops an empty ?set value', () => {
    expect(parseSessionParams('?set=noiseIre:').controls).not.toHaveProperty(
      'noiseIre',
    )
  })

  it('carries the source urls through untouched', () => {
    const p = parseSessionParams(
      `?iurl=${encodeURIComponent('http://x/a b.png')}&yt=${encodeURIComponent('https://y/?v=1')}`,
    )
    expect(p.iurl).toBe('http://x/a b.png')
    expect(p.yt).toBe('https://y/?v=1')
    expect(p.iurlb).toBe(null)
  })

  it('carries a teletype card, newlines and all', () => {
    const p = parseSessionParams(
      `?src=teletype&text=${encodeURIComponent('BE KIND\nREWIND')}`,
    )
    expect(p.src).toBe('teletype')
    expect(p.card).toEqual({
      text: 'BE KIND\nREWIND',
      crawl: false,
      boil: false,
      garble: false,
    })
    expect(p.cardb).toBe(null)
  })

  it('takes ?crawl on its own as the stock card, rolling', () => {
    expect(parseSessionParams('?src=teletype&crawl').card).toEqual({
      text: TELETYPE_DEFAULT.text,
      crawl: true,
      boil: false,
      garble: false,
    })
  })

  it('takes ?boil on its own as the stock card, boiling', () => {
    expect(parseSessionParams('?src=teletype&boil').card).toEqual({
      text: TELETYPE_DEFAULT.text,
      crawl: false,
      boil: true,
      garble: false,
    })
  })

  it('takes ?garble on its own as the stock card, on a bad wire', () => {
    expect(parseSessionParams('?src=teletype&garble').card).toEqual({
      text: TELETYPE_DEFAULT.text,
      crawl: false,
      boil: false,
      garble: true,
    })
  })

  it('keeps the two slots’ hands apart', () => {
    // ?boil is A's and ?boilb is B's: one card boiling and the other holding
    // still is a mix worth having, and the flags used to be easy to cross.
    const p = parseSessionParams(
      '?src=teletype&srcb=teletype&text=A&textb=B&boilb',
    )
    expect(p.card?.boil).toBe(false)
    expect(p.cardb?.boil).toBe(true)
  })

  it('clamps teletype text a link asks for', () => {
    // The reveal prints the card a chunk at a time, so an unbounded string
    // from a link is an unbounded animation.
    const p = parseSessionParams(`?text=${'A'.repeat(5000)}`)
    expect(p.card?.text).toHaveLength(TELETYPE_MAX)
  })
})

// The two halves of the contract, back to back. Everything below asks the same
// question — does what the writer emits survive the reader — because the one
// real bug this pair has produced was exactly that: ?srcb= wrote two of B's
// modes while the reader accepted four, so a shared link quietly downgraded
// source B to bars. Nothing caught it, because each half read fine alone.
const state = (over: Partial<SessionState> = {}): SessionState => ({
  controls: DEFAULT_CONTROLS,
  mod: [],
  sourceMode: HOME_SOURCE.a,
  sourceBMode: HOME_SOURCE.b,
  ytUrlA: '',
  ytUrlB: '',
  urlA: '',
  urlB: '',
  imgUrlA: '',
  imgUrlB: '',
  teletypeA: { text: '', crawl: false, boil: false, garble: false },
  teletypeB: { text: '', crawl: false, boil: false, garble: false },
  caption: '',
  speedA: SPEED_DEFAULT,
  speedB: SPEED_DEFAULT,
  reverb: REVERB_DEFAULT,
  dry: DRY_DEFAULT,
  cueA: null,
  cueB: null,
  ...over,
})

const roundTrip = (s: SessionState, existing = '') =>
  parseSessionParams(
    `?${writeSessionParams(new URLSearchParams(existing), s, 'named')}`,
  )

describe('session round trip', () => {
  it('returns every look it was given, exactly', () => {
    // Presets cover the authored looks; a mutated one covers the odd values a
    // session actually lands on, where 4-decimal rounding could bite. It does
    // not: the finest slider step in the schema is 0.001.
    const looks = [
      DEFAULT_CONTROLS,
      ...PRESETS.map(p => presetControls(p.patch)),
      mutate(presetControls(PRESETS[3]!.patch), ALL_SLIDERS, 0.4, () => 0.37),
    ]
    for (const controls of looks) {
      const back = roundTrip(state({ controls }))
      expect(presetControls(back.controls)).toEqual(controls)
    }
  })

  it('returns every source mode a link can carry', () => {
    for (const sourceMode of SOURCE_MODES) {
      const back = roundTrip(state({ sourceMode, ytUrlA: 'https://y/?v=1' }))
      // file has nothing to name, a clip off the shelf names a row in *this*
      // browser's library and nothing in the reader's, the starred Commons rolls
      // are that same local list, a screen share cannot be re-granted from a
      // link, and youtube travels as its url instead
      if (
        sourceMode === HOME_SOURCE.a ||
        sourceMode === 'file' ||
        sourceMode === 'library' ||
        sourceMode === 'browse' ||
        sourceMode === 'screen'
      ) {
        expect(back.src).toBe(null)
      } else if (sourceMode === 'youtube') {
        expect(back.src).toBe(null)
        expect(back.yt).toBe('https://y/?v=1')
      } else if (sourceMode === 'url') {
        expect(back.src).toBe(null)
      } else {
        expect(back.src).toBe(sourceMode)
      }
    }
  })

  it('returns every source B mode a link can carry', () => {
    for (const sourceBMode of SOURCE_B_MODES) {
      const back = roundTrip(state({ sourceBMode, ytUrlB: 'https://y/?v=2' }))
      if (
        sourceBMode === HOME_SOURCE.b ||
        sourceBMode === 'file' ||
        sourceBMode === 'library' ||
        sourceBMode === 'browse' ||
        sourceBMode === 'screen'
      ) {
        expect(back.srcb).toBe(null)
      } else if (sourceBMode === 'youtube') {
        expect(back.srcb).toBe(null)
        expect(back.ytb).toBe('https://y/?v=2')
      } else if (sourceBMode === 'url') {
        expect(back.srcb).toBe(null)
      } else {
        expect(back.srcb).toBe(sourceBMode)
      }
    }
  })

  it('returns a teletype card, mode and words and motion together', () => {
    const card = {
      text: 'BE KIND\nREWIND',
      crawl: true,
      boil: true,
      garble: true,
    }
    const back = roundTrip(state({ sourceMode: 'teletype', teletypeA: card }))
    expect(back.src).toBe('teletype')
    expect(back.card).toEqual(card)
    // B is on bars, so its card is not the reader's business
    expect(back.cardb).toBe(null)
  })

  it('leaves a card behind when the slot moved off teletype', () => {
    // The words are only the source while teletype is the source; a link made
    // after switching to bars must not resurrect the card on the far end.
    const back = roundTrip(
      state({
        sourceMode: 'bars',
        teletypeA: { text: 'HI', crawl: true, boil: true, garble: true },
      }),
    )
    expect(back.card).toBe(null)
  })

  // What `?src=` cannot say. A pool mode names the pool, so a link carrying it
  // alone hands the reader their own roll — which is the whole point of the
  // entry and the wrong answer for a link about the picture on screen. The file
  // goes in as its own address, under the same two keys a hand-written link
  // uses, and under no format of this app's own.
  it("returns a rolled still as the file's own address", () => {
    const back = roundTrip(
      state({
        sourceMode: 'wiki-random',
        imgUrlA: 'https://upload.wikimedia.org/a/b/Antinous.jpg',
      }),
    )
    expect(back.iurl).toBe('https://upload.wikimedia.org/a/b/Antinous.jpg')
    // The channel is left out beside it: `?src=wiki-random` means *roll one*,
    // and a roll fired on the far end would land on top of the picture this
    // link is about.
    expect(back.src).toBe(null)
  })

  it('returns a rolled clip under the video key', () => {
    const back = roundTrip(
      state({
        sourceMode: 'wiki-random',
        urlA: 'https://upload.wikimedia.org/a/b/Sunset.480p.vp9.webm',
      }),
    )
    expect(back.vurl).toBe(
      'https://upload.wikimedia.org/a/b/Sunset.480p.vp9.webm',
    )
    expect(back.iurl).toBe(null)
    expect(back.src).toBe(null)
  })

  // An archive.org clip reaches the tab as a whole-file download behind a
  // `blob:`, so that deck records no address at all (ui/useEngine.ts) and the
  // link falls back to naming the pool.
  it('sends a deck with no address as its pool', () => {
    const back = roundTrip(state({ sourceMode: 'ia-random' }))
    expect(back.src).toBe('ia-random')
    expect(back.vurl).toBe(null)
    expect(back.iurl).toBe(null)
  })

  // An address is the deck's own state and `commitDeck` clears it on every
  // source change, so a deck reporting none writes none — and a stale one on the
  // address bar has nothing to get in on. That is what replaced the writer's old
  // gate on the mode, which could not be kept: a `?iurl` link records its
  // address the moment it is read and the mode only once the still has decoded,
  // and the bar is rewritten a quarter-second in.
  it('writes no address for a deck that reports none', () => {
    const back = roundTrip(
      state({ sourceMode: 'bars' }),
      '?iurl=http://x/stale.png&vurl=http://x/stale.mp4',
    )
    expect(back.iurl).toBe(null)
    expect(back.vurl).toBe(null)
  })

  // A still over a card is still a card: the mode is what says so, and only a
  // pool mode is replaced by the address under it.
  it('keeps a mode that the address does not replace', () => {
    const back = roundTrip(
      state({ sourceMode: 'teletype', imgUrlA: 'http://x/a.png' }),
    )
    expect(back.src).toBe('teletype')
    expect(back.iurl).toBe('http://x/a.png')
  })

  // A saved look and a strip row are the same serializer minus this. A row that
  // says `?src=wiki-random` means *roll one* — pinning it to the file that was
  // up when the row was captured would be a different row.
  it('keeps a rolled address out of a saved look', () => {
    const q = writeProfileParams(
      state({
        sourceMode: 'wiki-random',
        imgUrlA: 'https://upload.wikimedia.org/a/b/Antinous.jpg',
      }),
    )
    expect(q.get('src')).toBe('wiki-random')
    expect(q.get('iurl')).toBe(null)
  })

  it('returns a video address typed into either deck', () => {
    const back = roundTrip(
      state({
        sourceMode: 'url',
        urlA: 'https://x.test/a.mp4',
        sourceBMode: 'url',
        urlB: 'https://x.test/b.webm',
      }),
    )
    expect(back.vurl).toBe('https://x.test/a.mp4')
    expect(back.vurlb).toBe('https://x.test/b.webm')
  })

  it('returns the playback settings', () => {
    const back = roundTrip(
      state({ speedA: 0.66, speedB: 1.5, reverb: 0.8, dry: 0.4 }),
    )
    expect(back.vapor).toEqual({
      speedA: 0.66,
      speedB: 1.5,
      reverb: 0.8,
      dry: 0.4,
    })
  })

  // A cue rides with the clip it was marked on, so a shared link of "this two
  // seconds of this file" opens on the two seconds and not just the file.
  it('carries a marked loop per slot', () => {
    const back = roundTrip(
      state({ cueA: { in: 4.25, out: 5.5 }, cueB: { in: 1, out: null } }),
    )
    expect(back.cueA).toEqual({ in: 4.25, out: 5.5 })
    expect(back.cueB).toEqual({ in: 1, out: null })
  })

  it('writes no cue params when nothing is cued', () => {
    const q = writeSessionParams(
      new URLSearchParams(),
      state(),
      'named',
    ).toString()
    expect(q).not.toContain('cuea')
    expect(q).not.toContain('cueb')
  })

  it('leaves the params it does not manage alone', () => {
    // A flag the loader reads has to survive the user then touching a slider.
    const q = writeSessionParams(
      new URLSearchParams('?debug=1&set=humAmp:9'),
      state({ controls: { ...DEFAULT_CONTROLS, noiseIre: 4 } }),
      'named',
    )
    expect(q.get('debug')).toBe('1')
    // ...but a managed key is rewritten from live state, not merged with it
    expect(q.get('set')).toBe('noiseIre:4')
  })

  it('drops ?surprise once the roll it asked for has happened', () => {
    // The address bar is rewritten from live state, and by then ?set= holds the
    // rolled look; leaving the flag on would reroll over it on every open.
    const q = writeSessionParams(
      new URLSearchParams('?surprise'),
      state({ controls: { ...DEFAULT_CONTROLS, noiseIre: 4 } }),
      'named',
    )
    expect(q.has('surprise')).toBe(false)
    expect(parseSessionParams(`?${q.toString()}`).controls.noiseIre).toBe(4)
  })

  it('keeps ?snow= through the rewrite the address bar makes', () => {
    // Also unlike ?surprise, and for a sharper reason: a burst leaves nothing
    // in ?set= to inherit it. A reload empties VRAM, so a loop that needed
    // starting still needs starting, and the flag is the only thing that says
    // so.
    const q = writeSessionParams(
      new URLSearchParams('?snow=1.5'),
      state({ controls: { ...DEFAULT_CONTROLS, fbMix: 0.7 } }),
      'named',
    )
    expect(q.get('snow')).toBe('1.5')
    expect(parseSessionParams(`?${q.toString()}`).snow).toBe(1.5)
  })

  it('leaves a saved look unkicked', () => {
    // A burst is an instruction about opening a link, and a profile is a look.
    // Recalling one mid-set onto running loops has nothing to start.
    expect(
      writeProfileParams(state({ controls: DEFAULT_CONTROLS })).has('snow'),
    ).toBe(false)
  })

  it('keeps ?seed= through the rewrite the address bar makes', () => {
    // Unlike ?surprise, a seed is not spent by the roll it fed: the point of it
    // is the next press, and a reload landing back on the same sequence.
    const q = writeSessionParams(
      new URLSearchParams('?seed=1234'),
      state({ controls: { ...DEFAULT_CONTROLS, noiseIre: 4 } }),
      'named',
    )
    expect(q.get('seed')).toBe('1234')
  })

  it('drops ?preset once the look it seeded has been written', () => {
    // The look omits every control at stock, so a preset left underneath it
    // would fill those in again: a knob dragged back to stock after picking vhs
    // read back as vhs, and the link changed meaning whenever vhs was retuned.
    const opened = parseSessionParams('?preset=vhs')
    expect(opened.controls.lumaMHz).toBe(2.8)
    const q = writeSessionParams(
      new URLSearchParams('?preset=vhs'),
      state({
        controls: {
          ...DEFAULT_CONTROLS,
          ...opened.controls,
          lumaMHz: DEFAULT_CONTROLS.lumaMHz,
        },
      }),
      'named',
    )
    expect(q.has('preset')).toBe(false)
    const back = presetControls(parseSessionParams(`?${q.toString()}`).controls)
    expect(back.lumaMHz).toBe(DEFAULT_CONTROLS.lumaMHz)
    expect(back.noiseIre).toBe(3)
  })

  it('reports a packed look that arrived damaged and applies none of it', () => {
    const packed = packControls({
      ...DEFAULT_CONTROLS,
      noiseIre: 4,
      hHold: 0.2,
    })
    const whole = parseSessionParams(`?p=${packed}`)
    expect(whole.damaged).toBe(false)
    expect(whole.controls).toEqual({ noiseIre: 4, hHold: 0.2 })
    const cut = parseSessionParams(`?p=${packed.slice(0, -1)}`)
    expect(cut.damaged).toBe(true)
    expect(cut.controls).toEqual({})
    // a hand-written ?set= beside it still lands, since that half was legible
    const both = parseSessionParams(`?p=${packed.slice(0, -1)}&set=noiseIre:9`)
    expect(both.damaged).toBe(true)
    expect(both.controls).toEqual({ noiseIre: 9 })
  })

  it('drops a managed key once its value returns to stock', () => {
    const q = writeSessionParams(
      new URLSearchParams('?set=noiseIre:4&speeda=0.5&src=sweep'),
      state(),
      'named',
    )
    expect(q.get('speeda')).toBe(null)
    expect(q.get('src')).toBe(null)
    // ...except the look itself, which stays as an empty marker: a stock look
    // is a look the link is asserting, and no query at all means a first
    // arrival instead.
    expect(q.get('set')).toBe('')
    expect(
      writeSessionParams(new URLSearchParams(), state(), 'packed').get('p'),
    ).toBe('')
    expect(parseSessionParams('?set=').controls).toEqual({})
    expect(parseSessionParams('?p=').controls).toEqual({})
    expect(parseSessionParams('').controls).toEqual(LANDING_LOOK)
  })
})

describe('the two forms of the look', () => {
  const look = state({ controls: { ...DEFAULT_CONTROLS, noiseIre: 4 } })

  it('writes the form it was asked for, and only that one', () => {
    const named = writeSessionParams(new URLSearchParams(), look, 'named')
    expect(named.get('set')).toBe('noiseIre:4')
    expect(named.has('p')).toBe(false)

    const packed = writeSessionParams(new URLSearchParams(), look, 'packed')
    expect(packed.get('p')).toBe(packControls(look.controls))
    expect(packed.has('set')).toBe(false)
  })

  it('round-trips through either', () => {
    for (const form of ['named', 'packed'] as const) {
      const q = writeSessionParams(new URLSearchParams(), look, form)
      expect(parseSessionParams(`?${q.toString()}`).controls.noiseIre).toBe(4)
    }
  })

  // Neither form is sticky any more: the caller says which it wants, so a bar
  // showing one and a share writing the other cannot drift into each other.
  it('replaces the other form when it finds one', () => {
    const stale = `?p=${packControls({ ...DEFAULT_CONTROLS, noiseIre: 9 })}`
    const q = writeSessionParams(new URLSearchParams(stale), look, 'named')
    expect(q.get('set')).toBe('noiseIre:4')
    expect(q.has('p')).toBe(false)
  })

  it('reads a hand-edited name over the packed look beside it', () => {
    const packed = packControls({ ...DEFAULT_CONTROLS, noiseIre: 9 })
    expect(
      parseSessionParams(`?p=${packed}&set=noiseIre:4`).controls.noiseIre,
    ).toBe(4)
  })

  it('is a shorter query packed than by name', () => {
    const packed = writeSessionParams(
      new URLSearchParams(),
      state({ controls: { ...DEFAULT_CONTROLS, noiseIre: 4, hHold: 0.2 } }),
      'packed',
    ).toString()
    const named = writeSessionParams(
      new URLSearchParams(),
      state({ controls: { ...DEFAULT_CONTROLS, noiseIre: 4, hHold: 0.2 } }),
      'named',
    ).toString()
    expect(packed.length).toBeLessThan(named.length)
  })
})

describe('a saved look', () => {
  it('carries the source addresses and nothing of the live query', () => {
    const q = writeProfileParams(
      state({
        controls: { ...DEFAULT_CONTROLS, noiseIre: 4 },
        sourceMode: 'url',
        urlA: 'http://x/b.mp4',
        imgUrlB: 'http://x/a.png',
      }),
    )
    // Both addresses come off the decks that are showing them, so a stale one
    // left on the address bar has nothing to get in on.
    expect(q.get('vurl')).toBe('http://x/b.mp4')
    expect(q.get('iurlb')).toBe('http://x/a.png')
    // The two a kept look must not inherit: ?preset= would re-apply an authored
    // patch under controls this look has since edited back to stock (?set= omits
    // them), and ?debug= is a state of this session, not of the look.
    expect(q.has('preset')).toBe(false)
    expect(q.has('debug')).toBe(false)
    expect(parseSessionParams(`?${q.toString()}`).controls.noiseIre).toBe(4)
  })

  it('reads back the look that was saved, over a preset in the live query', () => {
    // The case ?preset= would have broken: one of the preset's own controls
    // dragged back to stock before saving. ?set= omits it (it is at its default),
    // so a preset left alongside would hand the value back on recall.
    const key = CONTROL_KEYS.find(k => vhs?.patch[k] !== undefined)
    expect(key).toBeDefined()
    const controls = presetControls(vhs?.patch ?? {})
    if (key !== undefined) controls[key] = DEFAULT_CONTROLS[key]
    const back = parseSessionParams(
      `?${writeProfileParams(state({ controls }))}`,
    )
    expect(presetControls(back.controls)).toEqual(controls)
  })
})

describe('motion on a link', () => {
  const mod = [
    {
      target: 'fbZoom' as const,
      source: 'sine' as const,
      rateHz: 0.5,
      depth: 0.2,
    },
    {
      target: 'cfbMix' as const,
      source: 'lorenz' as const,
      rateHz: 2,
      depth: 0.45,
    },
  ]

  it('carries every routing back, exactly', () => {
    expect(roundTrip(state({ mod })).mod).toEqual(mod)
  })

  it('carries a beat lock, and leaves a free-running rate four fields wide', () => {
    const locked = [{ ...mod[0]!, syncDiv: 3 }, mod[1]!]
    const q = writeSessionParams(
      new URLSearchParams(),
      state({ mod: locked }),
      'named',
    )
    expect(q.get('mod')).toBe('fbZoom:sine:0.5:0.2:3,cfbMix:lorenz:2:0.45')
    expect(roundTrip(state({ mod: locked })).mod).toEqual(locked)
  })

  it('drops a division the current list no longer has, keeping the routing', () => {
    // The reader indexes straight into SYNC_DIVISIONS, so a hand-edited or
    // outlived index has to come back as a free-running rate rather than as a
    // lock that throws on the first frame.
    const [r] = parseSessionParams('?mod=fbZoom:sine:0.5:0.2:99').mod ?? []
    expect(r).toEqual(mod[0])
  })

  it('says "nothing is moving" out loud rather than by omission', () => {
    // Same argument as the empty ?set= marker: a link is a statement about a
    // session, so a still look has to be distinguishable from an old link that
    // never had an opinion — which leaves the reader's own bay alone.
    const q = writeSessionParams(new URLSearchParams(), state(), 'named')
    expect(q.get('mod')).toBe('')
    expect(parseSessionParams('?mod=').mod).toEqual([])
    expect(parseSessionParams('?set=').mod).toBe(null)
  })

  it('drops a routing whose control or source no longer exists', () => {
    const back = parseSessionParams(
      '?mod=fbZoom:sine:0.5:0.2,gone:sine:1:1,fbMix:notASource:1:1',
    )
    expect(back.mod).toEqual([mod[0]])
  })

  it('clamps a hand-edited rate or depth into range', () => {
    const [r] = parseSessionParams('?mod=fbZoom:sine:900:12').mod ?? []
    expect(r).toEqual({
      target: 'fbZoom',
      source: 'sine',
      rateHz: 10,
      depth: 1,
    })
  })

  it('caps how many routings a link can install', () => {
    const many = Array.from({ length: 30 }, () => 'fbMix:sine:1:0.3').join(',')
    expect(parseSessionParams(`?mod=${many}`).mod).toHaveLength(8)
  })

  it('takes a preset at its word about motion, and ?mod= over that', () => {
    // Presets that move are the point of the feature, so this asserts one
    // exists rather than skipping when none does.
    const moving = PRESETS.find(p => p.mod !== undefined)
    expect(moving, 'no preset carries motion').toBeDefined()
    const name = encodeURIComponent(moving?.name ?? '')
    expect(parseSessionParams(`?preset=${name}`).mod).toEqual(moving?.mod)
    // Someone who re-patched the bay after picking a preset copied this link:
    // the routings on it are the statement, not the preset's own.
    expect(
      parseSessionParams(`?preset=${name}&mod=fbZoom:sine:0.5:0.2`).mod,
    ).toEqual([mod[0]])
  })
})

describe('unknownSetKeys', () => {
  it('names the keys that are not controls', () => {
    expect(unknownSetKeys('noiseIre:9,noiseIRE:3,tint:30')).toEqual([
      'noiseIRE',
      'tint',
    ])
  })

  it('finds nothing in a set of real keys or an empty one', () => {
    expect(unknownSetKeys('noiseIre:9,chromaGain:1.6')).toEqual([])
    expect(unknownSetKeys('')).toEqual([])
  })
})
