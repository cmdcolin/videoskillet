import { describe, expect, it } from 'vitest'

import {
  SHIPPED_B_MODES,
  SHIPPED_MODES,
  SOURCE_B_MODES,
  SOURCE_DESC,
  SOURCE_KIND,
  SOURCE_KIND_DOC,
  SOURCE_KIND_LABEL,
  SOURCE_KIND_ORDER,
  SOURCE_MODES,
  canShareScreen,
  offeredModes,
} from './modes'
import {
  MODE_ORIGIN,
  POOL_MODE_FOR,
  POOL_MODES,
  presetsOf,
  rollTopicsOf,
} from './pools'

import type { SourceBMode, SourceKind, SourceMode } from './modes'

describe('source pickers', () => {
  // The kinds are a Record, so a mode with no kind cannot compile. What this
  // holds is the other half: a kind nobody put in the order would drop every
  // option filed under it out of the picker entirely, silently.
  it('offers every kind in a stated order', () => {
    const kinds = new Set<SourceKind>(Object.values(SOURCE_KIND))
    for (const kind of kinds) expect(SOURCE_KIND_ORDER).toContain(kind)
    expect(new Set(SOURCE_KIND_ORDER).size).toBe(SOURCE_KIND_ORDER.length)
  })

  // The menu is taller than a phone screen, so what sits first is what a
  // visitor can reach without scrolling.
  it('leads the picker with your own file, then the live inputs', () => {
    const offered = SOURCE_KIND_ORDER.flatMap(kind =>
      SOURCE_MODES.filter(m => SOURCE_KIND[m] === kind),
    )
    expect(offered[0]).toBe('file')
    expect(offered.indexOf('webcam')).toBeLessThan(offered.indexOf('bars'))
  })

  it('names every kind it labels', () => {
    for (const kind of SOURCE_KIND_ORDER)
      expect(Object.hasOwn(SOURCE_KIND_LABEL, kind)).toBe(true)
  })

  // docs/EFFECTS.md lists one line per band, so a labelled band with no summary
  // would print `undefined` on the page.
  it('summarizes every band it labels for the docs', () => {
    for (const kind of SOURCE_KIND_ORDER) {
      if (SOURCE_KIND_LABEL[kind] === null) continue
      expect(SOURCE_KIND_DOC[kind]).toBeTruthy()
    }
  })

  // Both decks offer both live inputs. B's live band used to hold the screen
  // share alone, and nothing about the signal path was making it so — the camera
  // was A's from the first commit and stayed that way because the picker, the
  // device state and the deinterlace had all been written to one deck. Pinned in
  // both directions, since "B has a camera too" is exactly the kind of fact a
  // deck-specific path added later would take back without anything noticing.
  it('offers both decks the same live band', () => {
    const live = (modes: readonly (SourceMode | SourceBMode)[]) =>
      modes.filter(m => SOURCE_KIND[m] === 'live')
    expect(live(SOURCE_B_MODES)).toEqual(['webcam', 'screen'])
    expect(live(SOURCE_MODES)).toEqual(live(SOURCE_B_MODES))
  })
})

// The two pool tables have to stay inverses. Nothing in the type system says so
// — both are plain records over closed unions, and each is exhaustive on its own
// — so a third pool added to one and forgotten in the other typechecks perfectly
// and rolls the wrong archive at runtime.
describe('the pool tables', () => {
  it('pair every mode with an origin and back again', () => {
    for (const mode of POOL_MODES) {
      expect(POOL_MODE_FOR[MODE_ORIGIN[mode]]).toBe(mode)
    }
  })

  it('cover every origin exactly once', () => {
    const origins = POOL_MODES.map(m => MODE_ORIGIN[m])
    expect(new Set(origins).size).toBe(POOL_MODES.length)
    expect(Object.keys(POOL_MODE_FOR).toSorted()).toEqual(origins.toSorted())
  })
})

// The shipped lists feed docs/EFFECTS.md (scripts/docgen.mjs), so a mode
// added to a picker and forgotten here would ship a page that under-describes
// the app — the same class of drift the generated page exists to end. The
// webcam assertion is the one the hand-written page actually got wrong: it said
// either deck takes one.
describe('the shipped mode lists', () => {
  it('are the full lists minus the dev-only YouTube bridge', () => {
    expect(SHIPPED_MODES).toEqual(SOURCE_MODES.filter(m => m !== 'youtube'))
    expect(SHIPPED_B_MODES).toEqual(SOURCE_B_MODES.filter(m => m !== 'youtube'))
  })

  // Widened to string before the diff: the two lists are closed unions with no
  // member in common at the type level, so `includes` on either rejects the
  // other's entries outright — which is the answer to a question nobody asked
  // here, since the point is to compare them as data.
  it('differ by the off switch on B, and nothing else', () => {
    const a: string[] = [...SHIPPED_MODES]
    const b: string[] = [...SHIPPED_B_MODES]

    expect(a.filter(m => !b.includes(m))).toEqual([])
    expect(b.filter(m => !a.includes(m))).toEqual(['none'])
  })

  it('describe every mode they offer, since the page prints the description', () => {
    for (const mode of SHIPPED_MODES) {
      expect(SOURCE_DESC[mode]).toBeTruthy()
    }
  })
})

describe('feed topics', () => {
  it.each(['commons', 'archive'] as const)(
    'names only pools that %s has, each once',
    origin => {
      const topics = rollTopicsOf(origin)
      const labels = new Set(presetsOf(origin).map(p => p.label))
      for (const t of topics)
        if (t.aim.topic !== undefined) expect(labels).toContain(t.aim.topic)
      expect(new Set(topics.map(t => t.value)).size).toBe(topics.length)
    },
  )
})

describe('screen sharing', () => {
  const getDisplayMedia = () => Promise.reject(new Error('unused'))

  it('is offered only where the browser has getDisplayMedia', () => {
    expect(canShareScreen(undefined)).toBe(false)
    expect(canShareScreen({})).toBe(false)
    expect(canShareScreen({ getDisplayMedia })).toBe(true)
  })

  it('drops the screen option and keeps the rest', () => {
    expect(offeredModes(SOURCE_MODES, false)).not.toContain('screen')
    expect(offeredModes(SOURCE_MODES, false)).toContain('webcam')
    expect(offeredModes(SOURCE_B_MODES, true)).toEqual([...SOURCE_B_MODES])
  })
})
