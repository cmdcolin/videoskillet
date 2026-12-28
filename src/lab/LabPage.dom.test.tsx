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
import { flushParams, forgetStories, storyHash } from './hashParams'
import { LabPage } from './LabPage'
import { NAMED, singleHash, SINGLES } from './singles'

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

// Where the page would go for an experiment, whether the sidebar names it or not.
const linkTo = (name: string) => {
  const link = screen.queryByRole('link', { name })
  return (
    link?.getAttribute('href') ??
    storyHash(SINGLES.find(s => s.name === name)!.id)
  )
}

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
    expect(linkTo('Video feedback')).toBe(
      '#story=feedback&set=walnut&code=closed',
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

test('names the first experiments in the sidebar, and one of the others while it is open', () => {
  location.hash = '#story=vhs'
  render(<LabPage />)
  const first = SINGLES.slice(0, NAMED).map(s => s.name)
  expect(inSidebar()).toEqual(first)
  navigate('#story=noinput')
  expect(inSidebar()).toEqual([...first, 'No-input television'])
  fireEvent.click(
    screen.getByRole('link', { name: `See all ${SINGLES.length} experiments` }),
  )
  expect(location.hash).toBe('')
})

test('keeps the clip in the address, and plays the one a link names', () => {
  location.hash = '#story=torn&show=fashion&clip=1'
  render(<LabPage />)
  expect(
    screen.getByRole('button', { name: /^Picture Fashion film: opening/ }),
  ).toBeDefined()
  flushParams()
  expect(location.hash).toContain('clip=1')
})

test.each([
  ['', /^Picture Girl with a Pearl Earring/],
  ['&a=nebula', /^Picture Nebula/],
  ['&show=fire', /^Picture (?!Girl with a Pearl)/],
])('opens the picture on what the address asks for: %s', (more, on) => {
  location.hash = `#story=torn${more}`
  render(<LabPage />)
  expect(screen.getByRole('button', { name: on })).toBeDefined()
})

test.each(['audioglitch', 'bender'])(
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

test('leads from the last experiment to the first, at the top of the page', async () => {
  lab.narrow = true
  const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  location.hash = '#story=stack'
  render(<LabPage />)
  const names = SINGLES.map(single => single.name)
  for (const name of [...names.slice(1), names[0]]) {
    fireEvent.click(screen.getByRole('link', { name: /^Next experiment/ }))
    await screen.findByRole('heading', { level: 1, name: name! })
  }
  expect(scrollTo).toHaveBeenCalledTimes(names.length)
  expect(scrollTo).toHaveBeenLastCalledWith(0, 0)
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
    expect(chosenOn('Picture')).toContain('Fashion')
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

  test('keeps the keyed dancer on the set under video feedback', () => {
    location.hash = '#story=chromakey'
    render(<LabPage />)
    navigate('#story=feedback')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Video feedback',
    )
    expect(lab.engine?.getControls().bKey).toBe(1)
    expect(lab.engine?.getControls().fbMix).toBeGreaterThan(0)
    expect(onTheSet()).toMatch(/Picture\s*Nebula/)
    expect(onTheSet()).toMatch(/Picture 2\s*ribbon/)
  })

  const settled = () => act(() => new Promise(r => setTimeout(r, 0)))

  test('keeps the key, its ghosts and the dragged dancer through feedback and the dirty mixer', async () => {
    location.hash = '#story=chromakey'
    render(<LabPage />)
    await settled()
    lab.engine?.applyControls({ bHPosUs: 12 })
    for (const hash of [
      '#story=feedback',
      '#story=dirtymixer',
      '#story=chromakey',
    ]) {
      navigate(hash)
      await settled()
    }
    const board = lab.engine?.getControls()
    expect(board?.bKey).toBe(1)
    expect(board?.bKeyFill).toBe(2)
    expect(board?.bHPosUs).toBe(12)
    expect(board?.bGenlock).toBe(1)
    expect(onTheSet()).toMatch(/Picture 2\s*ribbon/)
  })

  test('opening feedback over the key leaves the keyer alone', async () => {
    location.hash = '#story=chromakey'
    render(<LabPage />)
    await settled()
    navigate('#story=feedback')
    await settled()
    expect(lab.engine?.getControls().bKey).toBe(1)
    expect(lab.engine?.getControls().bKeyFill).toBe(2)
  })

  test('a reload of the address brings the whole session back', async () => {
    location.hash = '#story=chromakey'
    const first = render(<LabPage />)
    await settled()
    navigate('#story=feedback')
    await settled()
    fireEvent.click(screen.getByRole('radio', { name: 'living zebra' }))
    lab.engine?.applyControls({ bHPosUs: 12 })
    const fbComet = lab.engine?.getControls().fbComet
    expect(fbComet).toBeGreaterThan(0)
    flushParams()
    const link = location.hash
    first.unmount()
    forgetStories()
    lab.engine = fakeEngine()
    location.hash = link
    render(<LabPage />)
    await settled()
    const board = lab.engine.getControls()
    expect(board.bKey).toBe(1)
    expect(board.bHPosUs).toBe(12)
    expect(board.fbComet).toBe(fbComet)
    expect(onTheSet()).toMatch(/Picture 2\s*ribbon/)
    navigate(
      screen.getByRole('link', { name: 'Chroma key' }).getAttribute('href') ??
        '',
    )
    await settled()
    expect(lab.engine.getControls().fbComet).toBe(fbComet)
    expect(lab.engine.getControls().bKey).toBe(1)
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

  test('the chroma key shows when another loop holds the frame store, and takes it back', async () => {
    location.hash = '#story=chromakey'
    render(<LabPage />)
    await settled()
    navigate('#story=feedback')
    await settled()
    fireEvent.click(screen.getByRole('radio', { name: 'torn echoes' }))
    await settled()
    navigate('#story=chromakey')
    await settled()
    const lit = () =>
      within(screen.getByRole('radiogroup', { name: 'Patch' }))
        .getAllByRole('radio')
        .filter(r => r.getAttribute('aria-checked') === 'true')
    expect(lit()).toHaveLength(0)
    fireEvent.click(screen.getByRole('radio', { name: 'ghosts' }))
    expect(lit().map(r => r.textContent)).toEqual(['ghosts'])
    expect(lab.engine?.getControls().cfbMix).toBe(0)
  })

  test('the feedback loops let go of the frame the chroma key holds', async () => {
    location.hash = '#story=chromakey'
    render(<LabPage />)
    await settled()
    expect(lab.engine?.getControls().cfbHold).toBe(29)
    navigate('#story=feedback')
    await settled()
    expect(lab.engine?.getControls().cfbHold).toBe(0)
  })

  describe('leaving Stacked effects', () => {
    const boardOn = async (hash: string) => {
      location.hash = hash
      const page = render(<LabPage />)
      await settled()
      const board = lab.engine!.getControls()
      flushParams()
      page.unmount()
      forgetStories()
      lab.engine = fakeEngine()
      return board
    }
    test.each(['eaten', 'static'])(
      'opens the next experiment as the home page does, after %s',
      async preset => {
        const pulled = SINGLES.find(s => s.id === 'pulledtape')!
        const fresh = await boardOn(singleHash(pulled))
        location.hash = `#story=stack&preset=${preset}`
        render(<LabPage />)
        await settled()
        flushParams()
        navigate(linkTo('Pulled tape'))
        await settled()
        expect(lab.engine!.getControls()).toEqual(fresh)
        expect(onTheSet()).toMatch(/Picture\s*Girl with a Pearl Earring/)
        expect(onTheSet()).not.toMatch(/Picture 2/)
      },
    )

    test('opens the next experiment clean before the engine is up', async () => {
      const pulled = SINGLES.find(s => s.id === 'pulledtape')!
      const fresh = await boardOn(singleHash(pulled))
      location.hash = '#story=stack&preset=eaten&board=bKey:1,fbMix:0.66'
      const engine = lab.engine
      lab.engine = null
      const page = render(<LabPage />)
      navigate(linkTo('Pulled tape'))
      lab.engine = engine
      page.rerender(<LabPage />)
      await settled()
      expect(lab.engine!.getControls()).toEqual(fresh)
    })

    test('takes the magnet off the glass and its kicks off the bay', async () => {
      location.hash = '#story=magnet'
      render(<LabPage />)
      await settled()
      lab.engine!.demagnetise.mockClear()
      navigate(linkTo('Stacked effects'))
      await settled()
      expect(lab.engine!.demagnetise).toHaveBeenCalledOnce()
      expect(lab.engine!.getModSlots().map(s => s.target)).not.toContain(
        'magField',
      )
      navigate(linkTo('Pulled tape'))
      await settled()
      expect(lab.engine!.demagnetise).toHaveBeenCalledTimes(2)
    })

    test('sets up an experiment opened before the stack again, after a reload', async () => {
      location.hash = '#story=chromakey'
      const first = render(<LabPage />)
      await settled()
      navigate(linkTo('Stacked effects'))
      await settled()
      navigate(linkTo('Pulled tape'))
      await settled()
      flushParams()
      const link = location.hash
      first.unmount()
      forgetStories()
      lab.engine = fakeEngine()
      location.hash = link
      render(<LabPage />)
      await settled()
      navigate(linkTo('Chroma key'))
      await settled()
      expect(lab.engine.getControls().bKey).toBe(1)
      expect(onTheSet()).toMatch(/Picture\s*Nebula/)
    })

    test('comes back with the pictures picked for it', async () => {
      location.hash = '#story=stack&preset=eaten'
      render(<LabPage />)
      await settled()
      pickOn('Picture', 'Fashion')
      pickOn('Picture 2', 'dervish')
      await settled()
      flushParams()
      const set = onTheSet()
      navigate(linkTo('Pulled tape'))
      await settled()
      flushParams()
      expect(onTheSet()).not.toBe(set)
      navigate(linkTo('Stacked effects'))
      await settled()
      expect(onTheSet()).toBe(set)
    })

    test('comes back to the stack the reader built, also after a reload', async () => {
      location.hash = '#story=stack&preset=eaten&more=1'
      const first = render(<LabPage />)
      await settled()
      fireEvent.click(screen.getByRole('button', { name: 'Magnet' }))
      await settled()
      act(() => {
        lab.engine!.applyControls({ magX: 0.9, bHPosUs: 7 })
      })
      const built = lab.engine!.getControls()
      expect(built.magField).not.toBe(0)
      flushParams()
      navigate(linkTo('Pulled tape'))
      await settled()
      flushParams()
      const link = location.hash
      navigate(linkTo('Stacked effects'))
      await settled()
      expect(lab.engine!.getControls()).toEqual(built)
      expect(onTheSet()).toMatch(/Picture 2\s*flamenco/)

      flushParams()
      first.unmount()
      forgetStories()
      lab.engine = fakeEngine()
      location.hash = link
      render(<LabPage />)
      await settled()
      navigate(linkTo('Stacked effects'))
      await settled()
      expect(lab.engine.getControls()).toEqual(built)
      expect(onTheSet()).toMatch(/Picture\s*Nebula/)
      expect(onTheSet()).toMatch(/Picture 2\s*flamenco/)
    })
  })

  test('takes the magnet off as the reader leaves it, and keeps the rest', async () => {
    location.hash = '#story=magnet&over=swirl&strength=1'
    const first = render(<LabPage />)
    await settled()
    const engine = lab.engine!
    expect(engine.getControls().magField).toBe(1)
    engine.demagnetise.mockClear()
    navigate('#story=chromakey')
    await settled()
    expect(engine.getControls().magField).toBe(0)
    expect(engine.getControls().fbMix).toBeGreaterThan(0)
    expect(engine.getModSlots().map(s => s.target)).not.toContain('magPull')
    expect(engine.demagnetise).toHaveBeenCalledOnce()
    flushParams()
    const link = location.hash
    expect(link).not.toContain('magField')
    navigate(linkTo('Magnet on the glass'))
    await settled()
    expect(engine.getControls().magField).toBe(0)
    expect(engine.getControls().fbMix).toBeGreaterThan(0)

    first.unmount()
    forgetStories()
    lab.engine = fakeEngine()
    location.hash = link
    render(<LabPage />)
    await settled()
    expect(lab.engine.getControls().magField).toBe(0)
  })

  test('opens an older link without the magnet another page left on', async () => {
    location.hash =
      '#story=chromakey&s.magnet=over%3Dswirl&board=magField:1,fbMix:0.72,bKey:1'
    render(<LabPage />)
    await settled()
    expect(lab.engine!.getControls()).toMatchObject({
      magField: 0,
      fbMix: 0.72,
      bKey: 1,
    })
    navigate('#story=magnet')
    await settled()
    expect(screen.queryByRole('button', { name: 'Put it back' })).toBeNull()
  })

  test('mounts only the experiment on screen', () => {
    location.hash = '#story=chromakey'
    render(<LabPage />)
    navigate('#story=feedback')
    expect(screen.queryByRole('radiogroup', { name: 'Cut by' })).toBeNull()
    expect(screen.queryByRole('radiogroup', { name: 'Keyer' })).toBeNull()
  })

  test('brings an experiment back with the settings it left', () => {
    location.hash = '#story=feedback'
    render(<LabPage />)
    fireEvent.click(screen.getByRole('radio', { name: 'living zebra' }))
    navigate('#story=chromakey')
    navigate(
      screen
        .getByRole('link', { name: 'Video feedback' })
        .getAttribute('href') ?? '',
    )
    // The chroma key puts the set on a worn tape, so the loop has to be put back.
    fireEvent.click(screen.getByRole('button', { name: 'Put it back' }))
    expect(
      screen
        .getByRole('radio', { name: 'living zebra' })
        .getAttribute('aria-checked'),
    ).toBe('true')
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
    location.hash = '#story=chromakey'
    render(<LabPage />)
    navigate('#story=feedback')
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
  test('carries the chosen station from one story to the next', () => {
    location.hash = '#story=feedback&show=fire'
    render(<LabPage />)
    expect(chosenOn('Picture')).toContain('Fire and nature')
    navigate(linkTo('Loose cable'))
    expect(chosenOn('Picture')).toContain('Fire and nature')
  })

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
    navigate(linkTo('VHS deck'))
    expect(screen.getByRole('button', { name: 'More controls' })).toBeDefined()
    navigate(linkTo('Video feedback'))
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
    navigate(linkTo('Video feedback'))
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
    navigate('#story=chromakey')
    navigate('#story=feedback')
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
