import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { fakeContext, fakeEngine } from './fakeEngine'
import { flushParams, forgetStories, openFresh, storyHash } from './hashParams'
import { LabPage } from './LabPage'
import { boardParam } from './sessionLink'
import { PAGES, singleHash, SINGLES } from './singles'

import type { Controls } from '../core/controls'
import type * as Broadcast from './broadcast'
import type { FakeEngine } from './fakeEngine'

const lab = vi.hoisted(
  (): { engine: FakeEngine | null; shown: unknown[]; narrow: boolean } => ({
    engine: null,
    shown: [],
    narrow: false,
  }),
)

vi.mock('./useLabEngine', async () => {
  const { asEngine: engineOf } = await import('./fakeEngine')
  return {
    useLabEngine: () => ({
      engine: lab.engine === null ? null : engineOf(lab.engine),
      fatal: null,
      rebuilding: null,
      showPicture: (picture: unknown) => {
        lab.shown.push(picture)
      },
    }),
  }
})

vi.mock('./broadcast', async importOriginal => ({
  ...(await importOriginal<typeof Broadcast>()),
  useBroadcast: (channel: number, take: number) => ({ channel, take }),
  useSecondPicture: () => {},
}))

beforeEach(() => {
  lab.engine = fakeEngine()
  lab.shown = []
  lab.narrow = false
  // The page keeps the first answer object it gets, so the object reads the
  // width at the time it is asked.
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    get matches() {
      return lab.narrow && media === '(max-width: 1000px)'
    },
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  vi.stubGlobal('fetch', () => new Promise(() => {}))
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  flushParams()
  forgetStories()
  location.hash = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const navigate = (hash: string) =>
  act(() => {
    const oldURL = location.href
    history.replaceState(null, '', hash)
    window.dispatchEvent(
      new HashChangeEvent('hashchange', { oldURL, newURL: location.href }),
    )
  })

vi.mock('./smack', () => ({ primeSmack: () => {}, smack: () => {} }))

vi.mock('./techno', () => ({
  technoLoop: () => Promise.resolve('blob:techno'),
  breakbeatLoop: () => Promise.resolve('blob:break'),
  fastTechnoLoop: () => Promise.resolve('blob:fast'),
  songLoop: () => Promise.resolve('blob:song'),
  stepsLoop: () => Promise.resolve('blob:steps'),
  bassHit: () => Promise.resolve('blob:hit'),
}))

// Where the page would go for an experiment.
const linkTo = (id: string) =>
  storyHash(id, SINGLES.find(s => s.id === id)!.open)

const lead = (name: string) =>
  screen.getByRole('radio', { name }).getAttribute('aria-checked')

test.each(SINGLES)('says what a hand does in the $id story', single => {
  location.hash = `#story=${single.id}`
  render(<LabPage />)
  expect(screen.getByText(single.line)).toBeDefined()
})

describe('the mallet', () => {
  test.each(['loosecable', 'chromakey', 'feedback'])(
    'sits on the set in the %s story',
    story => {
      location.hash = `#story=${story}`
      render(<LabPage />)
      expect(
        screen.getAllByRole('button', { name: 'Hit the TV' }),
      ).toHaveLength(1)
    },
  )

  test('hits on every press, as the pointer goes down', async () => {
    location.hash = '#story=slantroll'
    render(<LabPage />)
    await act(() => new Promise(done => setTimeout(done, 0)))
    const { startFault } = lab.engine!
    startFault.mockClear()
    const button = screen.getByRole('button', { name: 'Hit the TV' })
    fireEvent.pointerDown(button, { button: 0 })
    fireEvent.pointerDown(button, { button: 0 })
    expect(startFault).toHaveBeenCalledTimes(2)
    fireEvent.click(button, { detail: 1 })
    expect(startFault).toHaveBeenCalledTimes(2)
    fireEvent.click(button, { detail: 0 })
    expect(startFault).toHaveBeenCalledTimes(3)
  })
})

describe('photo credits', () => {
  test.each([['slantroll', ['Metoc']]])(
    'name the author of every photo the %s story shows',
    (story, authors) => {
      location.hash = `#story=${story}`
      render(<LabPage />)
      for (const author of authors)
        expect(screen.getAllByRole('link', { name: author })).toHaveLength(1)
      expect(screen.queryByRole('link', { name: 'grm_wnr' })).toBeNull()
    },
  )

  test.each(['feedback', 'dirtymixer', 'slantroll'])(
    'gather every credit of the %s story in one line at the foot of the column',
    story => {
      location.hash = `#story=${story}`
      render(<LabPage />)
      const line = screen.getByRole('link', { name: 'Metoc' }).closest('p')!
      expect(line.closest('details')!.open).toBe(false)
      expect(
        within(line).getByRole('link', { name: 'SarniaMD2002' }),
      ).toBeDefined()
      expect(line.textContent).toMatch(/TV photo: SarniaMD2002, CC0/)
      expect(
        document.querySelectorAll('a[href*="commons.wikimedia"]'),
      ).toHaveLength(
        line.querySelectorAll('a[href*="commons.wikimedia"]').length,
      )
    },
  )
})

describe('the lab address', () => {
  test('drops one story’s settings when another story opens', () => {
    location.hash = '#story=loosecable&lead=svideo&set=walnut&code=closed'
    render(<LabPage />)
    expect(linkTo('feedback')).toBe(
      '#story=feedback&show=fire&clip=3&set=walnut&code=closed',
    )
  })

  test('remembers the lead picked on the loose cable', () => {
    location.hash = '#story=loosecable'
    render(<LabPage />)
    fireEvent.click(screen.getByRole('radio', { name: 'S-video pin' }))
    expect(new URLSearchParams(location.hash.slice(1)).get('lead')).toBe(
      'svideo',
    )
  })

  test('follows an edit of the story’s settings in the address bar', () => {
    location.hash = '#story=loosecable&lead=rca'
    render(<LabPage />)
    expect(lead('RCA plug')).toBe('true')
    navigate('#story=loosecable&lead=svideo')
    expect(lead('S-video pin')).toBe('true')
  })

  test('follows an edit of the set and the code panel in the address bar', () => {
    location.hash = '#story=loosecable&set=plain&code=closed&more=1'
    render(<LabPage />)
    navigate('#story=loosecable&set=walnut&code=open&more=1')
    expect(
      screen
        .getByRole('radio', { name: 'Walnut' })
        .getAttribute('aria-checked'),
    ).toBe('true')
    expect(screen.getByRole('complementary', { name: 'Code' })).toBeDefined()
  })

  test.each(['constructor', '__proto__', 'degauss', 'snowline'])(
    'shows the first story for #story=%s and says so in the address',
    id => {
      location.hash = `#story=${id}&set=walnut`
      render(<LabPage />)
      expect(location.hash).toBe('#story=feedback&set=walnut')
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
        'Video feedback',
      )
    },
  )

  const appHref = () => {
    const link = screen.getByRole('link', {
      name: /open this in the app/i,
      hidden: true,
    })
    fireEvent.pointerDown(link)
    return link.getAttribute('href') ?? ''
  }

  test.each([
    [
      'the loose cable',
      '#story=loosecable',
      () => {
        fireEvent.click(screen.getByRole('button', { name: 'Power' }))
      },
    ],
  ])(
    'opens %s in the app as it was before the set went off',
    (_, hash, off) => {
      location.hash = hash
      render(<LabPage />)
      const lit = appHref()
      off()
      expect(appHref()).toBe(lit)
      expect(lit).toMatch(/\/app\/#set=/)
      expect(lit).not.toMatch(/phosphor|vSize|crtCutoff/)
    },
  )
})

const inSidebar = () =>
  within(screen.getByRole('navigation', { name: 'Experiments' }))
    .getAllByRole('listitem')
    .map(item => item.textContent)

test('names every page in the sidebar, and leads back to the pictures', () => {
  location.hash = '#story=vhs'
  render(<LabPage />)
  expect(inSidebar()).toEqual(PAGES.map(page => page.name))
  fireEvent.click(
    screen.getByRole('link', {
      name: `See all ${PAGES.length} pages of the lab`,
    }),
  )
  expect(location.hash).toBe('')
})

describe('a page of several kinds', () => {
  const kinds = () => screen.getByRole('radiogroup', { name: 'Bad reception' })
  const lit = () => within(kinds()).getByRole('radio', { checked: true })
  const pick = async (name: string) => {
    fireEvent.click(within(kinds()).getByRole('radio', { name }))
    await waitFor(() => expect(lit().textContent).toBe(name))
  }
  const go = async (name: string) => {
    fireEvent.click(screen.getByRole('link', { name }))
    await screen.findByRole('heading', { level: 1, name })
  }

  test('opens an old link on its own kind, under the page’s name', () => {
    location.hash = '#story=dish&dish=drifting'
    render(<LabPage />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Bad reception',
    )
    expect(lit().textContent).toBe('satellite')
    expect(lead('drifting satellite')).toBe('true')
    expect(screen.getByRole('link', { current: 'page' }).textContent).toBe(
      'Bad reception',
    )
  })

  test('goes from kind to kind, and back to the last one', async () => {
    location.hash = '#story=scrambler'
    render(<LabPage />)
    await pick('aerial')
    expect(location.hash).toContain('story=pirate')
    await go('VHS deck')
    await go('Bad reception')
    expect(lit().textContent).toBe('aerial')
  })

  test('has every experiment on one page, and only one', () => {
    expect(
      PAGES.flatMap(page => page.kinds.map(kind => kind.id)).toSorted(),
    ).toEqual(SINGLES.map(s => s.id).toSorted())
  })
})

test('keeps the clip in the address, and plays the one a link names', () => {
  location.hash = '#story=torn&show=fashion&clip=1'
  render(<LabPage />)
  expect(
    screen.getByRole('button', {
      name: /^Picture Fashion Horizons \(1940\), part 2/,
    }),
  ).toBeDefined()
  flushParams()
  expect(location.hash).toContain('clip=1')
})

test.each([
  ['', /^Picture Lady in a veil/],
  ['&a=nebula', /^Picture Nebula/],
  ['&a=medusa', /^Picture Lady in a veil/],
  ['&show=fire', /^Picture (?!Lady in a veil)/],
])('opens the picture on what the address asks for: %s', (more, on) => {
  location.hash = `#story=torn${more}`
  render(<LabPage />)
  expect(screen.getByRole('button', { name: on })).toBeDefined()
})

test.each(['audioglitch'])(
  'offers the music on the picture of %s until it plays',
  async id => {
    location.hash = `#story=${id}`
    render(<LabPage />)
    fireEvent.click(screen.getByRole('button', { name: 'Play the music' }))
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Play the music' }),
      ).toBeNull(),
    )
  },
)

test('leads from the last page to the first, at the top of the page', async () => {
  lab.narrow = true
  const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  location.hash = '#story=stack'
  render(<LabPage />)
  const names = PAGES.map(page => page.name)
  for (const name of [...names.slice(1), names[0]]) {
    fireEvent.click(screen.getByRole('link', { name: /^Next:/ }))
    await screen.findByRole('heading', { level: 1, name: name! })
  }
  expect(scrollTo).toHaveBeenCalledTimes(names.length)
  expect(scrollTo).toHaveBeenLastCalledWith(0, 0)
})

test('keeps a video from a link until the reader picks another picture', async () => {
  location.hash = '#story=torn&vurl=https://a.test/b.mp4'
  render(<LabPage />)
  await screen.findByRole('button', { name: /^Picture your file/ })
  expect(storyHash('vhs')).toContain('vurl=')
  const menu = screen.getByRole('menu', { name: 'Picture', hidden: true })
  fireEvent.click(
    within(menu).getByRole('button', { name: /Nebula/, hidden: true }),
  )
  expect(location.hash).not.toContain('vurl')
  expect(storyHash('vhs')).not.toContain('vurl')
})

test('leaves a click with a key held to the browser', () => {
  location.hash = '#story=torn'
  render(<LabPage />)
  const vhs = screen.getByRole('link', { name: 'VHS deck' })
  expect(fireEvent.click(vhs, { ctrlKey: true })).toBe(true)
  expect(location.hash).toMatch(/^#story=torn/)
  expect(vhs.getAttribute('href')).toMatch(/^#story=vhs/)
})

test('lists every page under the name of the open one in a narrow window', async () => {
  lab.narrow = true
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  location.hash = '#story=torn'
  render(<LabPage />)
  const menu = screen.getByRole('menu', { name: 'Pages', hidden: true })
  const rows = within(menu).getAllByRole('button', { hidden: true })
  expect(rows).toHaveLength(PAGES.length)
  fireEvent.click(rows[PAGES.findIndex(page => page.name === 'VHS deck')]!)
  await screen.findByRole('heading', { level: 1, name: 'VHS deck' })
  expect(location.hash).toMatch(/^#story=vhs/)
})

test('gives the skip link a focusable experiment to land on', () => {
  location.hash = '#story=feedback'
  render(<LabPage />)
  const main = screen.getByRole('main')
  expect(main.id).toBe('experiment')
  expect(main.tabIndex).toBe(-1)
})

// The header's menus, Picture, Picture 2 and Sound, as the reader reads and picks them.
const onTheSet = () =>
  [
    ...screen
      .getByRole('group', { name: 'On the set' })
      .querySelectorAll(':scope > button[popovertarget]'),
  ]
    .map(b => b.textContent)
    .join(' ')

const choices = (tag: string) =>
  within(screen.getByRole('menu', { name: tag, hidden: true })).getAllByRole(
    'button',
    { hidden: true },
  )

const label = (item: HTMLElement) => item.textContent.replace(/^✓/, '')

const pickOn = (tag: string, name: string) =>
  fireEvent.click(choices(tag).find(item => label(item) === name)!)

const chosenOn = (tag: string) =>
  choices(tag)
    .filter(item => item.textContent.startsWith('✓'))
    .map(label)

describe('a dropped file', () => {
  test('goes to the audio story\u2019s own sound when it is audio', () => {
    URL.createObjectURL = vi.fn(() => 'blob:own')
    URL.revokeObjectURL = vi.fn()
    location.hash = '#story=audioglitch'
    render(<LabPage />)
    const song = new File(['x'], 'song.ogg', { type: 'audio/ogg' })
    fireEvent.drop(screen.getByText('More controls'), {
      dataTransfer: { files: [song] },
    })
    expect(chosenOn('Picture')).toEqual(['Lightning'])
    expect(chosenOn('Sound')).toEqual(['song.ogg'])
    expect(onTheSet()).toMatch(/Sound\s*song\.ogg/)
  })
})

describe('the pirate on your channel', () => {
  test('puts the rabbit ears on the set', () => {
    location.hash = '#story=pirate'
    render(<LabPage />)
    expect(
      screen.getByRole('group', { name: 'Rabbit-ear antenna' }),
    ).toBeTruthy()
    navigate('#story=loosecable')
    expect(
      screen.queryByRole('group', { name: 'Rabbit-ear antenna' }),
    ).toBeNull()
  })

  test('sends your file from the pirate and shows it on the set elsewhere', async () => {
    const bitmap = { width: 4, height: 3, close: () => {} }
    vi.stubGlobal('createImageBitmap', () => Promise.resolve(bitmap))
    location.hash = '#story=pirate'
    const { container } = render(<LabPage />)
    const input = container.querySelector('input[type=file]')!
    const file = new File(['x'], 'own.png', { type: 'image/png' })
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } })
      await Promise.resolve()
    })
    expect(lab.engine?.setImageSourceB).toHaveBeenCalledWith(bitmap)
    const own = { kind: 'image', bitmap }
    expect(lab.shown).not.toContainEqual(own)
    navigate('#story=loosecable')
    expect(lab.shown).toContainEqual(own)
  })
})

test('leaves a dancer on the chroma key after your own picture was the pirate', async () => {
  const bitmap = { width: 4, height: 3, close: () => {} }
  vi.stubGlobal('createImageBitmap', () => Promise.resolve(bitmap))
  location.hash = '#story=pirate'
  const { container } = render(<LabPage />)
  await act(async () => {
    fireEvent.change(container.querySelector('input[type=file]')!, {
      target: { files: [new File(['x'], 'own.png', { type: 'image/png' })] },
    })
    await Promise.resolve()
  })
  navigate(linkTo('chromakey'))
  await act(() => new Promise(done => setTimeout(done, 0)))
  expect(onTheSet()).toMatch(/Picture 2\s*ice dance/)
})

test('clips the guns on the tape’s own portrait, and not on another picture', async () => {
  const bitmap = { width: 4, height: 3, close: () => {} }
  vi.stubGlobal('createImageBitmap', () => Promise.resolve(bitmap))
  location.hash = '#story=pulledtape'
  const { container } = render(<LabPage />)
  await act(() => new Promise(done => setTimeout(done, 0)))
  const clip = () => {
    fireEvent.keyDown(window, { key: 's' })
    fireEvent.keyUp(window, { key: 's' })
    return lab.engine!.startFault.mock.lastCall?.[0].peak.matrixClip
  }
  expect(clip()).toBe(1)
  pickOn('Picture', 'Fashion')
  expect(clip()).toBe(0.2)
  pickOn('Picture', 'Girl with a Pearl Earring')
  expect(clip()).toBe(1)
  await act(async () => {
    fireEvent.change(container.querySelector('input[type=file]')!, {
      target: { files: [new File(['x'], 'own.png', { type: 'image/png' })] },
    })
    await Promise.resolve()
  })
  expect(clip()).toBe(0.2)
})

describe('the session', () => {
  test('puts a station, a keyed clip or nothing on deck B from the header', () => {
    location.hash = '#story=feedback&more=1'
    render(<LabPage />)
    expect(chosenOn('Picture 2')).toEqual(['off'])
    pickOn('Picture 2', 'dervish')
    expect(onTheSet()).toMatch(/Picture 2\s*dervish/)
    pickOn('Picture 2', 'Fashion')
    expect(chosenOn('Picture 2')).toEqual(['Fashion'])
    pickOn('Picture 2', 'off')
    expect(onTheSet()).toMatch(/Picture 2\s*off/)
  })

  test('calls for a sound on an experiment driven by one, until a sound starts', () => {
    location.hash = '#story=audioglitch'
    render(<LabPage />)
    const audio = () =>
      screen
        .getByRole('group', { name: 'On the set' })
        .querySelectorAll(':scope > button[popovertarget]')[1]!
    const calling = audio().className
    pickOn('Sound', 'Techno')
    expect(audio().className).not.toBe(calling)
    navigate('#story=feedback')
    expect(audio().className).not.toBe(calling)
  })

  test('plays a loop and stops it from the header', () => {
    location.hash = '#story=feedback'
    render(<LabPage />)
    pickOn('Sound', 'Breakbeat')
    expect(onTheSet()).toMatch(/Sound\s*Breakbeat/)
    expect(chosenOn('Sound')).toEqual(['Breakbeat'])
    pickOn('Sound', 'off')
    expect(onTheSet()).toMatch(/Sound\s*off/)
  })

  test('offers to play the picture on its experiment whenever it is not playing', () => {
    lab.engine!.audioState.context.mockReturnValue({
      ...fakeContext(),
      audioWorklet: { addModule: () => new Promise(() => {}) },
    })
    location.hash = '#story=pedals'
    render(<LabPage />)
    const offer = () =>
      screen.queryByRole('button', { name: 'Play the picture' })
    pickOn('Sound', 'Techno')
    fireEvent.click(offer()!)
    expect(chosenOn('Sound')).toEqual(['Bender'])
    expect(offer()).toBeNull()
    pickOn('Sound', 'off')
    expect(offer()).not.toBeNull()
  })

  const settled = () => act(() => new Promise(r => setTimeout(r, 0)))

  const boardOn = async (hash: string) => {
    location.hash = hash
    const page = render(<LabPage />)
    await settled()
    const board = lab.engine!.getControls()
    flushParams()
    page.unmount()
    forgetStories()
    lab.engine = fakeEngine()
    // Set quietly, because a hash change would reach the next page rendered.
    history.replaceState(null, '', '#')
    return board
  }
  // As an address writes a board, without the height of a caption, which rolls by
  // the clock.
  const rounded = (board: Controls) =>
    boardParam(board)
      .split(',')
      .filter(pair => !pair.startsWith('cgY:'))

  const HASHES = SINGLES.map(s => [s.id, singleHash(s)] as const)

  test.each(HASHES)(
    '%s opens the same after another page',
    async (id, hash) => {
      const fresh = await boardOn(hash)
      location.hash =
        id === 'chromakey' ? '#story=feedback' : '#story=chromakey&spin=still'
      render(<LabPage />)
      await settled()
      act(() =>
        lab.engine!.applyControls({ magField: 1, crtZoom: 2, bHPosUs: 9 }),
      )
      flushParams()
      navigate(linkTo(id))
      await settled()
      expect(rounded(lab.engine!.getControls())).toEqual(rounded(fresh))
    },
  )

  test.each(HASHES)('%s comes back as it was left', async (id, hash) => {
    location.hash = hash
    render(<LabPage />)
    await settled()
    for (const pad of screen.queryAllByRole('slider'))
      fireEvent.keyDown(pad, { key: 'ArrowRight', shiftKey: true })
    act(() => lab.engine!.applyControls({ bHPosUs: 9 }))
    await settled()
    flushParams()
    const built = lab.engine!.getControls()
    const set = onTheSet()
    navigate(linkTo(id === 'torn' ? 'vhs' : 'torn'))
    await settled()
    flushParams()
    navigate(linkTo(id))
    await settled()
    if (id === 'magnet') {
      expect(lab.engine!.getControls().magField).toBe(0)
      return
    }
    expect(rounded(lab.engine!.getControls())).toEqual(rounded(built))
    expect(onTheSet()).toBe(set)
    expect(screen.queryByRole('button', { name: 'Put it back' })).toBeNull()
  })

  test('comes back as it was left after a reload in between', async () => {
    location.hash = '#story=chromakey'
    const first = render(<LabPage />)
    await settled()
    act(() => lab.engine!.applyControls({ bHPosUs: 12 }))
    flushParams()
    navigate(linkTo('feedback'))
    await settled()
    flushParams()
    const link = location.hash
    expect(link).not.toContain('chromakey')
    first.unmount()
    lab.engine = fakeEngine()
    location.hash = link
    render(<LabPage />)
    await settled()
    navigate(linkTo('chromakey'))
    await settled()
    expect(lab.engine.getControls()).toMatchObject({ bKey: 1, bHPosUs: 12 })
    expect(onTheSet()).toMatch(/Picture 2\s*ice dance/)
  })

  test('comes back lit after the set was switched off', async () => {
    location.hash = '#story=loosecable'
    render(<LabPage />)
    await settled()
    const lit = lab.engine!.getControls()
    fireEvent.click(screen.getByRole('button', { name: 'Power' }))
    act(() => lab.engine!.applyControls({ phosphor: 0, vSize: 0 }))
    flushParams()
    navigate(linkTo('torn'))
    await settled()
    navigate(linkTo('loosecable'))
    await settled()
    expect(lab.engine!.getControls()).toEqual(lit)
  })

  test('shows an older link with other pages’ effects as it was shared', async () => {
    location.hash =
      '#story=feedback&s.chromakey=spin%3Dstill&up=chromakey&b=clip:0&a=nebula&board=bKey:1,fbMix:0.66'
    render(<LabPage />)
    await settled()
    expect(lab.engine!.getControls()).toMatchObject({ bKey: 1, fbMix: 0.66 })
    expect(onTheSet()).toMatch(/Picture\s*Nebula/)
    navigate(linkTo('torn'))
    await settled()
    expect(lab.engine!.getControls().bKey).toBe(0)
  })

  test('the camera on the rolling set reaches the TV', async () => {
    location.hash = '#story=slantroll'
    render(<LabPage />)
    await settled()
    fireEvent.click(screen.getByRole('radio', { name: 'camera on the set' }))
    await settled()
    expect(lab.engine?.getControls().fbMix).toBeGreaterThan(0.5)
    expect(lab.engine?.getControls().tintDeg).not.toBe(0)
  })

  test('leaves a script’s routing behind with the page it was patched on', async () => {
    location.hash = '#story=feedback'
    render(<LabPage />)
    await settled()
    act(() =>
      lab.engine!.setModSlots([
        ...lab.engine!.getModSlots(),
        {
          id: 1,
          target: 'tintDeg',
          source: 'sine',
          rateHz: 1,
          depth: 9,
          min: 0,
          max: 9,
        },
      ]),
    )
    navigate(linkTo('torn'))
    await settled()
    flushParams()
    expect(lab.engine!.getModSlots()).toEqual([])
    expect(location.hash).not.toContain('m.script')
  })

  test('puts the dancer back on a board keyed for a camera that has gone', async () => {
    location.hash = '#story=stack&preset=eaten&b=own&board=bKey:1,bKeySource:1'
    render(<LabPage />)
    await settled()
    expect(onTheSet()).toMatch(/Picture 2\s*flamenco/)
    expect(lab.engine!.getControls().bKeySource).toBe(0)
    expect(screen.queryByRole('button', { name: 'Put it back' })).toBeNull()
  })

  test('comes back lit after leaving while the set warms up', async () => {
    location.hash = '#story=loosecable'
    render(<LabPage />)
    await settled()
    const lit = lab.engine!.getControls()
    const power = () =>
      fireEvent.click(screen.getByRole('button', { name: 'Power' }))
    power()
    power()
    expect(lab.engine!.getControls().vSize).toBeLessThan(0.1)
    flushParams()
    navigate(linkTo('torn'))
    await settled()
    navigate(linkTo('loosecable'))
    await settled()
    expect(rounded(lab.engine!.getControls())).toEqual(rounded(lit))
  })

  test('remembers a page left for the pictures, and never the magnet’s', async () => {
    location.hash = '#story=feedback&loop=zebra'
    render(<LabPage />)
    await settled()
    navigate('#')
    expect(linkTo('feedback')).toContain('loop=zebra')
    cleanup()
    location.hash = '#story=magnet&strength=1'
    render(<LabPage />)
    await settled()
    navigate('#')
    expect(linkTo('magnet')).toBe('#story=magnet&over=dancer')
  })

  // A Back or a reload brings an address the page wrote, and a link one it has
  // never seen.
  test('finds the magnet off by Back and by a reload, and on by a link', async () => {
    const field = () => lab.engine!.getControls().magField
    location.hash = '#story=magnet&strength=1'
    const first = render(<LabPage />)
    await settled()
    expect(field()).toBe(1)
    flushParams()
    const [written, wrote] = [location.hash, history.state as unknown]
    expect(written).toContain('strength=1')
    navigate(linkTo('torn'))
    await settled()
    act(() => {
      const oldURL = location.href
      history.replaceState(wrote, '', written)
      window.dispatchEvent(
        new HashChangeEvent('hashchange', { oldURL, newURL: location.href }),
      )
    })
    await settled()
    expect(field()).toBe(0)
    first.unmount()
    history.replaceState(wrote, '', written)
    openFresh()
    lab.engine = fakeEngine()
    render(<LabPage />)
    await settled()
    expect(field()).toBe(0)
    navigate(linkTo('torn'))
    await settled()
    navigate(written)
    await settled()
    expect(field()).toBe(1)
  })

  test('starting one page over leaves the others as they were', async () => {
    location.hash = '#story=feedback&loop=zebra'
    render(<LabPage />)
    await settled()
    flushParams()
    navigate(linkTo('torn'))
    await settled()
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }))
    await settled()
    expect(linkTo('feedback')).toContain('loop=zebra')
  })

  test('the joystick’s beat leaves the steps the reader wrote', async () => {
    const steps = '8080-0808-2222-0000'
    location.hash = `#story=joystick&beat=${steps}`
    render(<LabPage />)
    await settled()
    fireEvent.click(screen.getByRole('button', { name: 'Throw on the beat' }))
    flushParams()
    expect(location.hash).toContain(`beat=${steps}`)
    navigate(linkTo('torn'))
    await settled()
    flushParams()
    expect(location.hash).toContain(`beat=${steps}`)
    navigate(linkTo('joystick'))
    await settled()
    expect(
      screen
        .getByRole('button', { name: 'Throw on the beat' })
        .getAttribute('aria-pressed'),
    ).toBe('true')
  })

  test('keeps the mallet on the beat with its page, and Start over takes it off', async () => {
    location.hash = '#story=slantroll'
    render(<LabPage />)
    await settled()
    const pressed = () =>
      screen
        .getByRole('button', { name: 'Hit the TV on the beat', hidden: true })
        .getAttribute('aria-pressed')
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Hit the TV on the beat',
        hidden: true,
      }),
    )
    expect(pressed()).toBe('true')
    navigate(linkTo('torn'))
    await settled()
    expect(pressed()).toBe('false')
    navigate(linkTo('slantroll'))
    await settled()
    expect(pressed()).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }))
    await settled()
    expect(pressed()).toBe('false')
    flushParams()
    expect(location.hash).not.toContain('mallet')
  })

  test('keeps a page’s own station when a write was still waiting', async () => {
    location.hash = '#story=feedback&show=fire'
    render(<LabPage />)
    await settled()
    act(() => lab.engine!.applyControls({ cfbLines: 3 }))
    navigate('#story=vhs&show=fashion')
    const link = linkTo('feedback')
    expect(link).toContain('show=fire')
    expect(link).toContain('cfbLines%3A3')
  })

  test('a press on the kind that is lit changes nothing', async () => {
    location.hash = '#story=feedback'
    render(<LabPage />)
    await settled()
    act(() => lab.engine!.applyControls({ cfbLines: 3 }))
    const before = history.length
    fireEvent.click(screen.getByRole('radio', { name: 'two loops' }))
    await settled()
    expect(history.length).toBe(before)
    expect(lab.engine!.getControls().cfbLines).toBe(3)
    expect(location.hash).toContain('cfbLines%3A3')
  })

  test('opens the next page clean before the engine is up', async () => {
    const pulled = SINGLES.find(s => s.id === 'pulledtape')!
    const fresh = await boardOn(singleHash(pulled))
    location.hash = '#story=stack&preset=eaten&board=bKey:1,fbMix:0.66'
    const engine = lab.engine
    lab.engine = null
    const page = render(<LabPage />)
    navigate(linkTo('pulledtape'))
    lab.engine = engine
    page.rerender(<LabPage />)
    await settled()
    expect(lab.engine!.getControls()).toEqual(fresh)
  })

  test('takes the magnet off the glass and its kicks off the bay', async () => {
    location.hash = '#story=magnet&strength=1'
    render(<LabPage />)
    await settled()
    lab.engine!.demagnetise.mockClear()
    navigate(linkTo('torn'))
    await settled()
    expect(lab.engine!.demagnetise).toHaveBeenCalledOnce()
    expect(lab.engine!.getControls().magField).toBe(0)
    expect(lab.engine!.getModSlots()).toEqual([])
  })

  test('mounts only the experiment on screen', () => {
    location.hash = '#story=chromakey'
    render(<LabPage />)
    navigate('#story=feedback')
    expect(screen.queryByRole('radiogroup', { name: 'Cut by' })).toBeNull()
    expect(screen.queryByRole('radiogroup', { name: 'Keyer' })).toBeNull()
  })

  test('a click on the experiment on screen keeps its settings', () => {
    location.hash = '#story=feedback'
    render(<LabPage />)
    fireEvent.click(screen.getByRole('radio', { name: 'living zebra' }))
    fireEvent.click(screen.getByRole('link', { name: 'Video feedback' }))
    expect(
      screen
        .getByRole('radio', { name: 'living zebra' })
        .getAttribute('aria-checked'),
    ).toBe('true')
  })

  test('starts over from stock with deck B empty', () => {
    location.hash = '#story=feedback&board=bKey:1&b=clip:0'
    render(<LabPage />)
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }))
    expect(lab.engine?.getControls().bKey).toBe(0)
    expect(onTheSet()).not.toMatch(/Picture 2/)
    expect(location.hash).toMatch(/^#story=feedback&clip=\d+$/)
  })
})

describe('turning the effect off', () => {
  const press = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }))
  const plain = () => (lab.engine?.setStab.mock.lastCall?.[0].hz ?? 0) > 0

  test('shows the plain picture and keeps every setting', () => {
    location.hash = '#story=feedback'
    render(<LabPage />)
    const board = lab.engine?.getControls()
    press('Turn effect off')
    expect(plain()).toBe(true)
    expect(lab.engine?.getControls()).toEqual(board)
    press('Turn effect on')
    expect(plain()).toBe(false)
  })

  test('ends when a hand moves a joystick or picks a preset', () => {
    location.hash = '#story=feedback'
    render(<LabPage />)
    press('Turn effect off')
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Echo joystick' }), {
      key: 'ArrowRight',
    })
    expect(plain()).toBe(false)
    press('Turn effect off')
    fireEvent.click(screen.getByRole('radio', { name: 'living zebra' }))
    expect(plain()).toBe(false)
  })

  test('stays through a move that plays by itself', () => {
    location.hash = '#story=feedback'
    render(<LabPage />)
    press('Turn effect off')
    act(() => lab.engine?.applyControls({ cfbLines: 3 }))
    expect(plain()).toBe(true)
  })

  describe('while a cycle writes the board', () => {
    const pad = () => screen.getByRole('slider', { name: 'Echo joystick' })
    // One frame of the cycle.
    const cycled = () =>
      act(() => lab.engine?.applyControls({ cfbLines: Math.random() }))
    const touch = { pointerType: 'touch', button: 0, pointerId: 1 }
    let now = 0

    beforeEach(() => {
      HTMLElement.prototype.setPointerCapture = () => {}
      location.hash = '#story=feedback'
      render(<LabPage />)
      now = performance.now()
      vi.spyOn(performance, 'now').mockImplementation(() => now)
      press('Turn effect off')
    })

    test('stays through a press on the bare panel, and a Tab into it', () => {
      const bare = screen.getByText('Echo').closest('div')!
      fireEvent.pointerDown(bare, { button: 0 })
      cycled()
      fireEvent.pointerUp(bare)
      fireEvent.click(bare)
      cycled()
      fireEvent.keyDown(pad(), { key: 'Tab' })
      cycled()
      expect(plain()).toBe(true)
    })

    test('stays through a swipe that starts on a joystick', () => {
      fireEvent.pointerDown(pad(), touch)
      cycled()
      now += 90
      cycled()
      fireEvent.pointerCancel(pad(), touch)
      cycled()
      expect(plain()).toBe(true)
    })

    test('ends when a finger rests on a joystick, or taps it', () => {
      fireEvent.pointerDown(pad(), touch)
      now += 200
      cycled()
      expect(plain()).toBe(false)
      fireEvent.pointerUp(pad(), touch)
      now += 1000
      press('Turn effect off')
      fireEvent.pointerDown(pad(), touch)
      cycled()
      expect(plain()).toBe(true)
      now += 60
      fireEvent.pointerUp(pad(), touch)
      expect(plain()).toBe(false)
    })
  })

  test('ends with the experiment, and with Start over', () => {
    location.hash = '#story=feedback'
    render(<LabPage />)
    press('Turn effect off')
    navigate('#story=magnet')
    expect(plain()).toBe(false)
    press('Turn effect off')
    expect(plain()).toBe(true)
    press('Start over')
    expect(plain()).toBe(false)
  })
})

describe('the picture on A', () => {
  test('lists every clip on the station, and credits the one picked', () => {
    location.hash = '#story=feedback&show=fire'
    const { container } = render(<LabPage />)
    const clip = () => /Clip: [^,]+/.exec(container.textContent)?.[0]
    const before = clip()
    expect(before).toBeDefined()
    const clips = within(
      screen.getByRole('menu', { name: 'Picture', hidden: true }),
    )
      .getByText('clips')
      .parentElement!.querySelectorAll('button')
    expect(clips.length).toBeGreaterThan(1)
    const other = [...clips].find(n => !n.textContent.startsWith('✓'))
    fireEvent.click(other!)
    expect(clip()).toBeDefined()
    expect(clip()).not.toBe(before)
  })

  test('puts the nebula on the chroma key, beside the stations', () => {
    location.hash = '#story=chromakey'
    render(<LabPage />)
    expect(chosenOn('Picture')).toEqual(['Nebula'])
    expect(onTheSet()).toMatch(/Picture\s*Nebula/)
    pickOn('Picture', 'Fashion')
    expect(chosenOn('Picture')[0]).toBe('Fashion')
  })

  test('sends your own picture from the pirate on B, and keeps A on the station it jams', () => {
    location.hash = '#story=pirate'
    render(<LabPage />)
    const named = (tag: string) => choices(tag).map(label)
    expect(named('Picture')).not.toContain('Your file…')
    expect(named('Picture 2')).toContain('Your file…')
    expect(named('Picture 2')).toContain('Camera')
  })
})

describe('a session link whose panel and board disagree', () => {
  test('shows the board, as an experiment opened again does', () => {
    location.hash =
      '#story=feedback&loop=colour&knobs=cfbLines:2&board=cfbLines:-6,chromaGain:0.3'
    render(<LabPage />)
    expect(lab.engine!.getControls().chromaGain).toBe(0.3)
    expect(
      screen.getByRole<HTMLInputElement>('slider', {
        name: 'Mixer loop',
        hidden: true,
      }).value,
    ).toBe('0')
    expect(screen.getByRole('button', { name: 'Put it back' })).toBeTruthy()
    expect(lead('acid colour')).toBe('false')
  })

  test('keeps a link whose panel and board agree as it was', () => {
    location.hash = '#story=feedback&loop=colour'
    render(<LabPage />)
    const board = lab.engine!.getControls()
    flushParams()
    const link = location.hash
    cleanup()
    lab.engine = fakeEngine()
    location.hash = link
    render(<LabPage />)
    expect(lab.engine.getControls()).toEqual(board)
    expect(screen.queryByRole('button', { name: 'Put it back' })).toBe(null)
    expect(lead('acid colour')).toBe('true')
  })
})

describe('full screen', () => {
  const fill = (el: Element | null) =>
    act(() => {
      Object.defineProperty(document, 'fullscreenElement', {
        configurable: true,
        value: el,
      })
      document.dispatchEvent(new Event('fullscreenchange'))
    })
  const allow = (value: boolean) =>
    Object.defineProperty(document, 'fullscreenEnabled', {
      configurable: true,
      value,
    })

  afterEach(() => {
    Reflect.deleteProperty(document, 'fullscreenElement')
    Reflect.deleteProperty(document, 'fullscreenEnabled')
  })

  test('drops the cabinet, keeps the controls and lists the experiments', () => {
    allow(true)
    location.hash = '#story=torn'
    render(<LabPage />)
    fill(screen.getByRole('main'))
    expect(document.querySelector('[data-set="none"]')).not.toBeNull()
    expect(screen.getByRole('slider', { name: 'Tear' })).toBeDefined()
    fireEvent.click(
      within(screen.getByRole('main')).getByRole('button', {
        name: /VHS deck/,
        hidden: true,
      }),
    )
    expect(location.hash).toContain('story=vhs')
    fill(null)
    expect(document.querySelector('[data-set="none"]')).toBeNull()
  })

  test('is not offered where the browser cannot fill the display', () => {
    allow(false)
    render(<LabPage />)
    expect(screen.queryByRole('button', { name: 'Full screen' })).toBeNull()
  })
})

// The page is up well before its engine is, and a reload always has a board in
// the address.
test('a hand and a cycle move the controls of a linked board once the engine is up', async () => {
  location.hash =
    '#story=feedback&board=fbMix:0.66,fbRotateDeg:2&cycle.howl-joystick=1'
  await new Promise(done => setTimeout(done, 20))
  const engine = lab.engine!
  lab.engine = null
  const view = render(<LabPage />)
  await act(() => new Promise(done => setTimeout(done, 20)))
  lab.engine = engine
  view.rerender(<LabPage />)
  await act(() => new Promise(done => setTimeout(done, 20)))
  expect(engine.getControls().fbRotateDeg).toBe(2)
  fireEvent.keyDown(
    screen.getByRole('slider', { name: 'Spin and zoom joystick' }),
    { key: 'ArrowRight', shiftKey: true },
  )
  expect(engine.getControls().fbRotateDeg).toBeCloseTo(3)
  const { cfbFilterMHz } = engine.getControls()
  await waitFor(() =>
    expect(engine.getControls().cfbFilterMHz).not.toBe(cfbFilterMHz),
  )
})

describe('More controls', () => {
  const press = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }))
  const pads = () =>
    screen
      .queryAllByRole('slider')
      .filter(
        el =>
          el.getAttribute('aria-roledescription') !== null &&
          el.closest('[class*="docs"]') !== null,
      )
  const holds = () =>
    screen.queryAllByRole('button').filter(b => b.dataset.throw !== undefined)
  const recorders = () =>
    screen.queryAllByRole('button', { name: /^Record a move/ })

  test.each(SINGLES)('keeps the $id page to what it is about', ({ id }) => {
    location.hash = `#story=${id}`
    render(<LabPage />)
    expect(pads().length).toBeLessThanOrEqual(3)
    expect(holds().length).toBeLessThanOrEqual(3)
    expect(recorders()).toEqual([])
    expect(screen.queryByRole('radiogroup', { name: 'TV' })).toBeNull()
  })

  test('brings out the rest, and puts it away', () => {
    location.hash = '#story=feedback'
    render(<LabPage />)
    press('More controls')
    expect(pads()).toHaveLength(6)
    expect(holds()).toHaveLength(6)
    expect(recorders()).toHaveLength(6)
    expect(screen.getByRole('radiogroup', { name: 'TV' })).toBeDefined()
    expect(onTheSet()).toMatch(/Picture 2/)
    press('Fewer controls')
    expect(pads()).toHaveLength(3)
    expect(onTheSet()).not.toMatch(/Picture 2/)
  })

  test('stays as it was left on each experiment, and through Start over', () => {
    location.hash = '#story=feedback'
    render(<LabPage />)
    press('More controls')
    flushParams()
    expect(location.hash).toContain('more=1')
    navigate(linkTo('vhs'))
    expect(screen.getByRole('button', { name: 'More controls' })).toBeDefined()
    navigate(linkTo('feedback'))
    expect(screen.getByRole('button', { name: 'Fewer controls' })).toBeDefined()
    press('Start over')
    expect(location.hash).toContain('more=1')
    expect(screen.getByRole('button', { name: 'Fewer controls' })).toBeDefined()
  })

  test('keeps the button that stops a move an address set going', () => {
    location.hash = '#story=feedback&cycle.howl-joystick=1'
    render(<LabPage />)
    press('Stop cycling on the Howl joystick')
    expect(
      screen.queryByRole('button', { name: /cycl.* Howl joystick$/i }),
    ).toBeNull()
  })

  test('leaves a held key working while its button is folded away', () => {
    location.hash = '#story=feedback'
    render(<LabPage />)
    fireEvent.keyDown(window, { key: 'j' })
    expect(lab.engine!.startFault.mock.lastCall?.[0].peak).toMatchObject({
      fbShiftX: 0.12,
    })
    fireEvent.keyUp(window, { key: 'j' })
  })

  test('leaves an effect that is off as it is', () => {
    location.hash = '#story=feedback'
    render(<LabPage />)
    press('Turn effect off')
    press('More controls')
    act(() => lab.engine?.applyControls({ cfbLines: 3 }))
    expect(screen.getByRole('button', { name: 'Turn effect on' })).toBeDefined()
  })

  test('comes back open after Back leaves it with a pad cycling', () => {
    location.hash = '#story=feedback&more=1&cycle.echo-joystick=1'
    render(<LabPage />)
    act(() => lab.engine?.applyControls({ cfbLines: 3 }))
    navigate('#story=vhs')
    navigate(linkTo('feedback'))
    expect(screen.getByRole('button', { name: 'Fewer controls' })).toBeDefined()
  })

  test('lets go of a held button it puts away', () => {
    HTMLElement.prototype.setPointerCapture = () => {}
    location.hash = '#story=feedback&more=1'
    const heal = vi.fn<() => void>()
    lab.engine!.startFault.mockReturnValue(heal)
    render(<LabPage />)
    vi.useFakeTimers()
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Shove' }), {
      button: 0,
      pointerId: 1,
    })
    press('Fewer controls')
    act(() => {
      vi.runOnlyPendingTimers()
    })
    vi.useRealTimers()
    expect(heal).toHaveBeenCalled()
  })

  test('keeps the second picture’s menu for a reader who has just emptied it', () => {
    location.hash = '#story=feedback&b=clip:0'
    render(<LabPage />)
    pickOn('Picture 2', 'off')
    expect(onTheSet()).toMatch(/Picture 2\s*off/)
  })
})

test('saves, shares and shows the code from one menu', () => {
  location.hash = '#story=feedback'
  render(<LabPage />)
  const menu = within(
    screen.getByRole('menu', { name: 'Save or share', hidden: true }),
  )
  expect(
    menu.getAllByRole('button', { hidden: true }).map(b => b.textContent),
  ).toEqual(['Save a clip', 'Share this setup', 'Show the code'])
  // The browser closes the menu from the button that was pressed, so it has to
  // still be there when its words change.
  const code = menu.getByRole('button', { name: 'Show the code', hidden: true })
  fireEvent.click(code)
  expect(screen.getByRole('complementary', { name: 'Code' })).toBeDefined()
  expect(code.isConnected).toBe(true)
  expect(code.textContent).toBe('Hide the code')
})
