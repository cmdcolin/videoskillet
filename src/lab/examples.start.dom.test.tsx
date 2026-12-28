import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { fakeEngine, storyProps } from './fakeEngine'
import { flushParams } from './hashParams'
import { boardOf, STACKS } from './stacks'
import { STORIES } from './stories'

import type { ControlKey } from '../core/controls'
import type * as Broadcast from './broadcast'
import type { FakeEngine } from './fakeEngine'

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'

vi.mock('./broadcast', async importOriginal => ({
  ...(await importOriginal<typeof Broadcast>()),
  useBroadcast: () => {},
  useSecondPicture: () => {},
  useForeground: () => {},
  useBackdrop: () => {},
}))

vi.mock('./techno', () => ({
  technoLoop: () => Promise.resolve('blob:techno'),
  breakbeatLoop: () => Promise.resolve('blob:break'),
  fastTechnoLoop: () => Promise.resolve('blob:fast'),
  songLoop: () => Promise.resolve('blob:song'),
  stepsLoop: () => Promise.resolve('blob:steps'),
  bassHit: () => Promise.resolve('blob:hit'),
}))

const UNCHECKED: ReadonlyMap<string, string> = new Map([
  [
    'pirate',
    'the example opens with the ears at rest, which stories/pirate.dom.test.tsx checks',
  ],
])

interface Check {
  opens: string
  // A control that moves with the time, which the two cannot agree on.
  moves?: ControlKey
  choices?: {
    names: string
    state: (index: number) => string
    // What the panel draws the choices as, where it is not all radio buttons.
    roles?: readonly ('button' | 'radio')[]
  }
}

const CHECKS: Readonly<Record<string, Check>> = {
  stack: {
    opens: '{ controls: board(STACKS[0].on) }',
    // The circuits run together, so each button adds one to the first preset.
    choices: {
      roles: ['button', 'radio'],
      names: 'OFF.map(c => c.name)',
      state: i => `{ controls: board(adding(${i + 1})) }`,
    },
  },
  camera: {
    opens: '{ controls: START, mod: [] }',
  },
  chromakey: {
    opens: '{ controls: START, mod: [] }',
    choices: {
      names: 'PATCHES.map(p => p.name)',
      state: i =>
        `{ controls: { ...START, ...PATCHES[${i}].patch }, mod: PATCHES[${i}].mod }`,
    },
  },
  dirtymixer: {
    opens: '{ controls: START }',
    choices: {
      names: "['off', 'on']",
      state: i => `{ controls: [START, GENLOCKED][${i}] }`,
    },
  },
  dish: {
    opens: 'look(LINKS[0])',
    choices: {
      names: 'LINKS.map(l => l.name)',
      state: i => `look(LINKS[${i}])`,
    },
  },
  shortcircuit: {
    opens: '{ controls: START }',
  },
  torn: {
    opens: 'TEARS[0]',
    choices: {
      names: 'TEARS.map(t => t.name)',
      state: i => `TEARS[${i}]`,
    },
  },
  pulledtape: {
    opens: '{ controls: PULLS[0].controls, mod: [] }',
    choices: {
      names: 'PULLS.map(p => p.name)',
      state: i =>
        `{ controls: PULLS[${i}].controls, mod: PULLS[${i}].mod ?? [] }`,
    },
  },
  enhancer: {
    opens: '{ controls: { ...SET, ...BENDS[0].patch } }',
    // The faults run together, so each button after the first adds one.
    choices: {
      roles: ['button'],
      names: 'BENDS.slice(1).map(b => b.name)',
      state: i =>
        `{ controls: Object.assign({ ...SET }, ...BENDS.slice(0, ${i + 2}).map(b => b.patch)) }`,
    },
  },
  feedback: {
    opens: '{ controls: { ...DESK, ...PRESETS[0].patch } }',
    choices: {
      names: 'PRESETS.map(p => p.name)',
      state: i => `{ controls: { ...DESK, ...PRESETS[${i}].patch } }`,
    },
  },
  magnet: {
    opens: '{ controls: { ...HELD, ...OVER[0].patch }, mod: OVER[0].mod }',
    choices: {
      names: 'OVER.map(o => o.name)',
      state: i =>
        `{ controls: { ...HELD, ...OVER[${i}].patch }, mod: OVER[${i}].mod }`,
    },
  },
  audioglitch: {
    opens: '{ controls: PATCHES[0].patch, mod: PATCHES[0].mod }',
    choices: {
      names: 'PATCHES.map(p => p.name)',
      state: i => `{ controls: PATCHES[${i}].patch, mod: PATCHES[${i}].mod }`,
    },
  },
  bender: {
    opens: 'TUNES[0].look(...TUNES[0].start)',
    choices: {
      names: 'TUNES.map(t => t.name)',
      state: i => `TUNES[${i}].look(...TUNES[${i}].start)`,
    },
  },
  // Its pedals are the browser's own, in place of bender's.
  pedals: {
    opens: '{ controls: START }',
  },
  tapeloop: {
    opens: '{ controls: START }',
  },
  noinput: {
    opens: '{ controls: START }',
  },
  joystick: {
    opens: 'look(PATCHES[0], HOME)',
    choices: {
      roles: ['button'],
      names: 'PATCHES.map(p => p.name)',
      state: i => `look(PATCHES[${i}], HOME)`,
    },
  },
  loosecable: {
    opens: '{ controls: SVIDEO, mod: sag(SVIDEO.aChromaPin) }',
    choices: {
      names: "['S-video pin', 'RCA plug']",
      state: i =>
        `{ controls: [SVIDEO, RCA][${i}], mod: [sag(SVIDEO.aChromaPin), []][${i}] }`,
    },
  },
  pinmatrix: {
    opens: '{ controls: START, mod: MOD }',
    choices: {
      names: 'PATCHES.map(p => p.name)',
      state: i =>
        `{ controls: { ...START, ...PATCHES[${i}].rig }, mod: slotsFor(cellsOf(PATCHES[${i}].pins), 1, PATCHES[${i}]) }`,
    },
  },
  pinchfont: {
    moves: 'cgY',
    opens: '{ controls: { ...START, ...PRESETS[0].patch }, mod: [] }',
    choices: {
      names: 'PRESETS.map(p => p.name)',
      state: i =>
        `{ controls: { ...START, ...PRESETS[${i}].patch }, mod: PRESETS[${i}].mod }`,
    },
  },
  scrambler: {
    opens: '{ controls: START }',
    choices: {
      names: 'SYSTEMS.map(s => s.label)',
      state: i => `{ controls: { ...START, ...SYSTEMS[${i}].patch } }`,
    },
  },
  slantroll: {
    opens: '{ controls: START }',
    choices: {
      names: 'SETS.map(s => s.label)',
      state: i => `{ controls: { ...START, ...SETS[${i}].patch } }`,
    },
  },
  vhs: {
    opens: '{ controls: START }',
    choices: {
      names: 'TAPES.map(t => t.label)',
      state: i => `{ controls: { ...START, ...TAPES[${i}].patch } }`,
    },
  },
}

const OPEN = '<script type="module">'
const FIRST_DOM_LINE = "const canvas = document.getElementById('screen')"

const tidy = (json: string): unknown =>
  JSON.parse(json, (_, value: unknown) =>
    typeof value === 'number' ? Number(value.toFixed(9)) : value,
  )

const declared = (id: string, expression: string) => {
  const html = readFileSync(
    join(process.cwd(), 'public/lab/examples', `${id}.html`),
    'utf8',
  )
  const script = html.slice(html.indexOf(OPEN) + OPEN.length)
  const data = script.slice(
    script.indexOf('\n', script.search(/from\s+'/)),
    script.indexOf(FIRST_DOM_LINE),
  )
  const json: unknown = runInNewContext(
    `${data}\nJSON.stringify(${expression})`,
    {},
  )
  return typeof json === 'string' ? tidy(json) : json
}

const example = (id: string, expression: string) => {
  const state = declared(id, expression)
  const controls =
    typeof state === 'object' && state !== null && 'controls' in state
      ? state.controls
      : {}
  return {
    controls: tidy(
      JSON.stringify({
        ...DEFAULT_CONTROLS,
        ...(typeof controls === 'object' && controls !== null ? controls : {}),
      }),
    ),
    mod:
      typeof state === 'object' && state !== null && 'mod' in state
        ? state.mod
        : null,
  }
}

const names = (id: string, expression: string) => {
  const list = declared(id, expression)
  return Array.isArray(list) ? list.map(String) : []
}

const shown = (engine: FakeEngine, withMod: boolean) => ({
  controls: tidy(JSON.stringify(engine.getControls())),
  mod: withMod ? tidy(JSON.stringify(engine.getModSlots())) : null,
})

const settle = () => act(() => Promise.resolve())

const open = async (id: string) => {
  const story = STORIES.find(s => s.id === id)
  const engine = fakeEngine()
  const props = storyProps(engine)
  render(
    <>
      {story?.Stage === undefined ? null : <story.Stage {...props} />}
      {story?.Panel === undefined ? null : <story.Panel {...props} />}
    </>,
  )
  await settle()
  return engine
}

beforeEach(() => {
  location.hash = ''
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  URL.revokeObjectURL = vi.fn()
})

// A choice queues a write to the address, on a timer that would otherwise
// fire after the test's window is gone.
afterEach(() => {
  flushParams()
  cleanup()
  vi.restoreAllMocks()
})

test('the stack example has every preset of its page', () => {
  expect(names('stack', 'STACKS.map(s => s.name)')).toEqual(
    STACKS.map(s => s.name),
  )
  for (const [i, { on }] of STACKS.entries())
    expect(
      example('stack', `{ controls: board(STACKS[${i}].on) }`).controls,
    ).toEqual(tidy(JSON.stringify(boardOf(on))))
})

describe('the standalone example for each lab story', () => {
  test('is checked against its story unless it is named as unchecked', () => {
    for (const { id } of STORIES)
      expect(id in CHECKS || UNCHECKED.has(id), id).toBe(true)
  })

  for (const [id, { opens, moves, choices }] of Object.entries(CHECKS)) {
    const still = ({ controls, mod }: { controls: unknown; mod: unknown }) => ({
      controls: tidy(
        JSON.stringify(controls, (key, value: unknown) =>
          key === moves ? 0 : value,
        ),
      ),
      mod,
    })
    test(`${id} opens where its story opens`, async () => {
      const engine = await open(id)
      const wanted = example(id, opens)
      expect(still(shown(engine, wanted.mod !== null))).toEqual(still(wanted))
    })

    if (choices !== undefined)
      test(`${id} sets each choice as its story does`, async () => {
        const engine = await open(id)
        // Some pages keep part of their choices behind this button.
        const more = screen.queryByRole('button', { name: /^More / })
        if (more !== null) fireEvent.click(more)
        const options = names(id, choices.names)
        expect(options.length).toBeGreaterThan(1)
        for (const [i, name] of options.entries()) {
          const [button] = (choices.roles ?? (['radio'] as const)).flatMap(
            role => screen.queryAllByRole(role, { name }),
          )
          fireEvent.click(button!)
          await settle()
          const wanted = example(id, choices.state(i))
          expect(still(shown(engine, wanted.mod !== null)), name).toEqual(
            still(wanted),
          )
        }
      })
  }
})
