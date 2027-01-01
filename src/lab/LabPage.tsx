import { useEffect, useMemo, useRef, useState } from 'react'

import { Button, ToggleButtonGroup, useMediaQuery } from '../ui/LabDiagram'
import { EAR_LIMIT, EARS_AT_REST } from './aerial'
import { useAgentVerbs } from './agentApi'
import { appLink } from './appLink'
import { BeatMallet } from './BeatMallet'
import { useBackdrop } from './broadcast'
import { ClipButton, ClipCard } from './clip'
import { CodePanel } from './CodePanel'
import { CreditsLine } from './creditsLine'
import { cyclesMoving } from './cycling'
import { cameraOnB, DeckBContext, deckBName, useDeckBState } from './deck'
import { DeckBSource } from './deckB'
import {
  BENDER,
  BENDER_NAME,
  CAN_SHARE_SOUND,
  DrumsContext,
  MIC,
  OWN,
  soundToPlay,
  STEPS,
  STEPS_NAME,
  TRACKS,
  useDrumMachine,
} from './drumMachine'
import { useEffectOff } from './effectOff'
import { Footage, LicenceNote } from './footage'
import {
  atHome,
  bareStoryHash,
  dropParam,
  flagCodec,
  flushParams,
  goHome,
  keepParam,
  keepParamAs,
  numberCodec,
  pageHash,
  pointCodec,
  readParam,
  readParamAs,
  replaceHash,
  slugCodec,
  storyHash,
  storyParams,
  writeParam,
} from './hashParams'
import { hitBySlug, shotOf } from './hits'
import styles from './lab.module.css'
import { labApi } from './labApi'
import { MoreButton } from './more'
import { MoreContext } from './moreContext'
import { NoticeContext, PICTURE_FAILED } from './notice'
import { KeepMenu, OnTheSet, SetMenu } from './OnTheSet'
import { useOwnPicture } from './ownPicture'
import { usePictureKeys } from './pictureKeys'
import { plainClick } from './plainClick'
import { switchOff, switchOn, WARM_MS } from './power'
import { Reopened } from './reopened'
import { Session } from './session'
import {
  boardFrom,
  boardParam,
  deckFrom,
  deckParam,
  modsFrom,
  modsParam,
} from './sessionLink'
import { anyTake, clipNames, SHOWS } from './shows'
import { pageOf, PAGES, SINGLES } from './singles'
import { Snow } from './Snow'
import { useSongVerb } from './songApi'
import { useStepsVerbs } from './stepsApi'
import { STORIES } from './stories'
import { CLIPS } from './stories/chromakeyClips'
import { useMallet } from './stories/mallet'
import { Credit, PhotoCredits } from './stories/photoCredits'
import { resolveStory } from './storyAliases'
import { ToApp } from './ToApp'
import { TvSet } from './TvSet'
import { useClip } from './useClip'
import { useFullScreen } from './useFullScreen'
import { useHashState } from './useHashState'
import { useLabEngine } from './useLabEngine'
import { useShareLink } from './useShareLink'
import { watcherOn } from './watch'

import type { Controls } from '../core/controls'
import type { Engine } from '../core/gpu/pipeline'
import type { Ears } from './aerial'
import type { CutBy } from './deck'
import type { Drums } from './drumMachine'
import type { SourceKind } from './engineCode'
import type { Codec } from './hashParams'
import type { SetBand } from './OnTheSet'
import type { PictureFrom } from './ownPicture'
import type { Page } from './singles'
import type { Story } from './story'
import type { Picture } from './useLabEngine'
import type { ReactNode } from 'react'

const CODE_KEY = 'lab-code'

const EAR = numberCodec(-EAR_LIMIT, EAR_LIMIT)
const EARS = pointCodec(EAR, EAR)
const EARS_HOME = { x: EARS_AT_REST.left, y: EARS_AT_REST.right }

const SHOW = slugCodec(SHOWS.map(s => s.slug))

// A clip's place in its station's list.
const CLIP: Codec<number> = {
  read: text => (/^\d{1,3}$/.test(text) ? Number(text) : null),
  write: String,
}

// What an address that names no experiment opens: one that shows the reader's
// own picture whole.
const FALLBACK = STORIES.find(s => s.id === 'feedback')!

const storyFromHash = () => {
  const asked = readParam('story')
  const { id, params } = resolveStory(asked ?? FALLBACK.id)
  const shown = STORIES.some(s => s.id === id) ? id : FALLBACK.id
  if (asked !== null && asked !== shown) {
    writeParam('story', shown)
    for (const [name, value] of Object.entries(params ?? {}))
      writeParam(name, value)
  }
  return shown
}

const BACKDROPS = [
  ...new Set(
    STORIES.flatMap(s => (s.backdrop === undefined ? [] : [s.backdrop])),
  ),
]

function Backdrop({
  url,
  showPicture,
}: {
  url: string
  showPicture: (picture: Picture) => void
}) {
  useBackdrop(url, showPicture)
  return null
}

const soundName = (drums: Drums) =>
  drums.playing === null
    ? null
    : drums.playing === MIC
      ? 'microphone'
      : drums.playing === OWN
        ? drums.ownName || 'your sound'
        : drums.playing === STEPS
          ? STEPS_NAME
          : drums.playing === BENDER
            ? BENDER_NAME
            : (TRACKS[drums.playing]?.name ?? null)

interface Sound {
  name: string | null
  playing: number | null
  started: boolean
  ownName: string
}

const SILENT: Sound = { name: null, playing: null, started: false, ownName: '' }

// The drums belong to the lab, so a beat started on one experiment keeps
// driving the picture on the next.
function WithDrums({
  engine,
  level,
  plain,
  onSound,
  onDrums,
  children,
}: {
  engine: Engine
  level: number
  plain: boolean
  onSound: (sound: Sound) => void
  onDrums: (drums: Drums) => void
  children: (drums: Drums) => ReactNode
}) {
  const drums = useDrumMachine(engine, level, plain)
  useStepsVerbs(drums)
  useSongVerb(drums)
  const name = soundName(drums)
  const { playing, started, ownName } = drums
  useEffect(
    () => onSound({ name, playing, started, ownName }),
    [name, playing, started, ownName, onSound],
  )
  useEffect(() => onDrums(drums))
  return children(drums)
}

// `to` is asked for the address once what is still queued is in it.
const goTo = (to: () => string) => {
  flushParams()
  const hash = to()
  if (hash !== location.hash) location.hash = hash
}

const backdropOf = (story: Story) =>
  story.backdrop === undefined ? null : BACKDROPS.indexOf(story.backdrop)

const backdropNamed = (name: string | null) => {
  const at = BACKDROPS.findIndex(b => b.name.toLowerCase() === name)
  return at < 0 ? null : at
}

// The picture A opens on. An address that names a picture has that one, and one
// that names a station or a clip and no picture has the station. Any other, and one
// that names a picture the lab no longer has, has what the experiment brings.
const pictureAsked = (story: Story) => {
  const a = readParam('a')
  if (a !== null) return backdropNamed(a) ?? backdropOf(story)
  return readParam('clip') !== null || readParam('show') !== null
    ? null
    : backdropOf(story)
}

// The board and the modulation of an address that has them. Deck B and the picture
// are read by the page's own state.
const restoreFrom = (session: Session, id: string) => {
  const board = readParam('board')
  if (board === null) return
  session.restore(
    id,
    [...new URLSearchParams(location.hash.slice(1))].flatMap(([k, v]) =>
      k.startsWith('m.') ? [[k.slice(2), modsFrom(v)] as const] : [],
    ),
    boardFrom(board),
  )
}

// What the address has for the reader's own video on B, which it cannot carry.
const OWN_ON_B = 'own'

// A board is keyed for what was on B, so with something else there the experiment
// opens from its settings.
const boardFits = (mineOnB: boolean) => {
  if (mineOnB === (readParam('b') === OWN_ON_B)) return true
  dropParam('board')
  dropParam('b')
  return false
}

const sessionAtLoad = () => {
  const session = new Session()
  if (boardFits(false)) restoreFrom(session, storyFromHash())
  return session
}

const deckAsked = () => {
  const b = readParam('b')
  return b === null ? null : deckFrom(b)
}

// The panel covers the page below 1200 px, so a saved "open" from a wide
// window is not carried over to a narrow one; an explicit #code=open still is.
const codeOpenAtStart = () => {
  const asked = readParam('code')
  return asked === null
    ? localStorage.getItem(CODE_KEY) === 'open' &&
        window.matchMedia('(min-width: 1200px)').matches
    : asked === 'open'
}

export function LabPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const mainRef = useRef<HTMLElement>(null)
  const screen = useFullScreen(mainRef)
  const { engine, fatal, rebuilding, showPicture, drawAtLeast } =
    useLabEngine(canvasRef)
  const [storyId, setStoryId] = useState(storyFromHash)
  const [retries, setRetries] = useState<Readonly<Record<string, number>>>({})
  const story = STORIES.find(s => s.id === storyId) ?? FALLBACK
  const page = pageOf(story.id)
  const line = SINGLES.find(s => s.id === story.id)?.line
  const shownId = useRef(story.id)
  useEffect(() => {
    shownId.current = story.id
  }, [story.id])
  const [session] = useState(sessionAtLoad)
  if (engine !== null) {
    session.attach(engine)
    session.open(story, retries[story.id] ?? 0)
  }
  const { deck, setVideo, setCutout } = useDeckBState(deckAsked)
  const Panel = story.Panel
  const [sound, onSound] = useState<Sound>(SILENT)
  const drumsRef = useRef<Drums | null>(null)
  const bFile = useRef<HTMLInputElement>(null)
  const soundFile = useRef<HTMLInputElement>(null)
  const [backdrop, setBackdrop] = useState(() => pictureAsked(story))
  const [rods, setRods] = useHashState('ears', EARS, EARS_HOME)
  const ears = useMemo(() => ({ left: rods.x, right: rods.y }), [rods])
  const [earsTouched, setEarsTouched] = useState(false)
  const setEars = ({ left, right }: Ears) => {
    setEarsTouched(true)
    setRods({ x: left, y: right })
  }
  const [station, setStation] = useHashState('show', SHOW, 0)
  const [clip, setClip] = useState(() => readParamAs('clip', CLIP, anyTake()))
  const [loading, setLoading] = useState(false)
  const { channel } = SHOWS[station]!
  const [on, setOn] = useState(true)
  const [perch, setPerch] = useState<HTMLElement | null>(null)
  const [credits, setCredits] = useState<HTMLElement | null>(null)
  const [warning, setWarning] = useState<string | null>(null)
  const [code, setCode] = useState(codeOpenAtStart)
  const [source, setSource] = useState<SourceKind>('image')
  const ownOnB = story.ownOnB === true
  const whacks = useRef<Set<(byKick: boolean) => void>>(new Set())
  const onWhack = (heard: (byKick: boolean) => void) => {
    whacks.current.add(heard)
    return () => {
      whacks.current.delete(heard)
    }
  }
  const soundTaker = useRef<((file: File) => void) | null>(null)
  const onSoundFile = (take: (file: File) => void) => {
    soundTaker.current = take
    return () => {
      if (soundTaker.current === take) soundTaker.current = null
    }
  }
  const mallet = useMallet(perch, byKick => {
    if (on) for (const heard of whacks.current) heard(byKick)
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing =
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      const chord = e.metaKey || e.ctrlKey || e.altKey
      if (typing || chord) return
      const key = e.key.toLowerCase()
      if (key === 'w' && !e.repeat) mallet.swing()
      else if (key === 'f' && !e.repeat && screen.can) screen.flip()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  // Kept by the opening it was pressed in, so the next experiment and Start over
  // come up with their effect on.
  const openKey = `${story.id}-${retries[story.id] ?? 0}`
  const [offIn, setOffIn] = useState<string | null>(null)
  // The opening in which the reader took the second picture off, which keeps its
  // menu so they can put one back.
  const [emptied, setEmptied] = useState<string | null>(null)
  const effectOff = offIn === openKey
  const bodyRef = useRef<HTMLDivElement>(null)
  useEffectOff({
    engine,
    bay: session.bayFor(story.id),
    area: bodyRef,
    off: effectOff && on,
    onTouched: () => setOffIn(null),
  })
  const effectButton = (
    <Button
      type="button"
      data-effect-off
      disabled={!on || engine === null}
      onClick={() => setOffIn(effectOff ? null : openKey)}
    >
      {effectOff ? 'Turn effect on' : 'Turn effect off'}
    </Button>
  )
  // A finger turns the effect off from the picture, which stays in view while it
  // plays; a mouse has the buttons beside the page's others.
  const coarse = useMediaQuery('(pointer: coarse)')
  const film = useClip(canvasRef, engine, story.id, drawAtLeast, setWarning)
  const filmButton = <ClipButton clip={film} disabled={engine === null} />
  const filming = film.filming || film.finishing
  const actionsRef = useRef<HTMLDivElement>(null)
  // Stop goes with the clip, and leaves its place to the menu that started it.
  const wasFilming = useRef(false)
  useEffect(() => {
    if (
      wasFilming.current &&
      !filming &&
      document.activeElement === document.body
    )
      actionsRef.current?.querySelector('button')?.focus()
    wasFilming.current = filming
  }, [filming])
  const shared = useShareLink(`${page.name} · videoskillet lab`)
  // Read from the address in `onHash`, once the story being left has been
  // remembered with its own.
  const [more, setMore] = useState(() => readParamAs('more', flagCodec, false))
  const [malletOnBeat, setMalletOnBeat] = useState(() =>
    readParamAs('mallet', flagCodec, false),
  )
  const kept = useRef<Controls | null>(null)
  const glides = useRef<(() => void)[]>([])
  // Whether the picture is still coming up after the set was switched on.
  const [warming, setWarming] = useState(false)
  const asSet = on && !warming

  const stopGlides = () => {
    for (const stop of glides.current) stop()
    glides.current = []
    setWarming(false)
  }

  const flipSet = () => {
    if (engine !== null) {
      stopGlides()
      if (on) {
        kept.current = engine.getControls()
        glides.current = switchOff(engine)
      } else if (kept.current !== null) {
        const { phosphor, phosphorBleed, crtBloom, crtHalation } = kept.current
        engine.applyControls({ phosphor, phosphorBleed, crtBloom, crtHalation })
        setWarming(true)
        const lit = setTimeout(() => setWarming(false), WARM_MS)
        glides.current = [
          () => clearTimeout(lit),
          ...switchOn(engine, kept.current),
        ]
      }
    }
    setOn(o => !o)
  }

  const toggleCode = () => {
    const next = code ? 'closed' : 'open'
    localStorage.setItem(CODE_KEY, next)
    writeParam('code', next)
    setCode(!code)
  }

  const offered = useRef<Picture | null>(null)
  const mine = useRef<Picture | null>(null)

  const put = (picture: Picture) => {
    setSource(picture.kind)
    showPicture(picture)
  }

  const [onB, setOnB] = useState<Picture | null>(null)

  const show = (picture: Picture) => {
    offered.current = picture
    if (mine.current === null || ownOnB) put(picture)
  }

  const own = useOwnPicture((picture, link) => {
    // A link in the address goes once something else is on.
    if (link !== readParam('vurl')) dropParam('vurl')
    mine.current = picture
    setOnB(picture)
    const next = ownOnB ? null : (picture ?? offered.current)
    if (next !== null) put(next)
  }, setWarning)
  const ownRef = useRef(own)
  useEffect(() => {
    ownRef.current = own
  })
  // A video from a link: `vurl=` in the address, or a script's vfLab.show.
  useEffect(() => {
    labApi.show = url => ownRef.current.openUrl(url)
    const asked = readParam('vurl')
    if (asked !== null) ownRef.current.openUrl(asked)
    return () => {
      labApi.show = undefined
    }
  }, [])
  const pictureKeys = usePictureKeys(own)
  const stationClips = clipNames(channel)
  const pictureName =
    !ownOnB && own.from === 'file'
      ? 'your file'
      : !ownOnB && own.from === 'camera'
        ? 'your camera'
        : backdrop !== null
          ? BACKDROPS[backdrop]!.name
          : (stationClips[clip % Math.max(stationClips.length, 1)] ??
            SHOWS[station]!.name)

  // What the header's menus offer. A takes a station and one of its clips, a
  // picture an experiment brought, or the reader's file or camera. B takes the
  // keyed clips, a station, or the reader's own; on a story with a second
  // transmitter the reader's own goes to B through the same picker as A's.
  const mineFrom = own.from
  const ownCut: CutBy =
    deck.spec?.kind === 'file' || deck.spec?.kind === 'camera'
      ? deck.spec.cut
      : story.cutsOwnB === true
        ? 'person'
        : 'colour'
  const onAir = backdrop === null && (ownOnB || mineFrom === 'station')
  const onBackdrop =
    backdrop !== null &&
    backdrop === backdropOf(story) &&
    (ownOnB || mineFrom === 'station')
  const clipAt = clip % Math.max(stationClips.length, 1)
  const yours = (is: (from: PictureFrom) => boolean) => [
    {
      label: 'Your file…',
      chosen: is('file'),
      pick: () => pictureKeys.press('file'),
    },
    {
      label: 'Camera',
      chosen: is('camera'),
      pick: () => pictureKeys.press('camera'),
    },
  ]
  const aBands: SetBand[] = [
    {
      head: 'stations',
      choices: SHOWS.map((tv, i) => ({
        label: tv.name,
        chosen: onAir && station === i,
        pick: () => {
          if (!ownOnB) {
            own.station()
            setBackdrop(null)
          }
          setStation(i)
        },
      })),
    },
    {
      head: 'clips',
      choices: onAir
        ? stationClips.map((name, i) => ({
            label: name,
            chosen: clipAt === i,
            pick: () => setClip(i),
          }))
        : [],
    },
    {
      head: 'pictures',
      choices: BACKDROPS.map((b, i) => ({
        label: b.name,
        chosen: (ownOnB || mineFrom === 'station') && backdrop === i,
        pick: () => {
          if (!ownOnB) own.station()
          setBackdrop(i)
        },
      })),
    },
    { head: 'yours', choices: ownOnB ? [] : yours(from => mineFrom === from) },
  ]
  const spec = deck.spec
  const bBands: SetBand[] = [
    {
      head: null,
      choices: [
        {
          label: 'off',
          chosen: spec === null,
          pick: () => {
            setEmptied(openKey)
            deck.set(null)
          },
        },
      ],
    },
    {
      head: 'keyed clips',
      choices: CLIPS.map((c, i) => ({
        label: c.label,
        chosen: spec?.kind === 'clip' && spec.clip === i,
        pick: () => deck.set({ kind: 'clip', clip: i }),
      })),
    },
    {
      head: 'stations',
      choices: SHOWS.map(tv => ({
        label: tv.name,
        chosen: spec?.kind === 'station' && spec.channel === tv.channel,
        pick: () =>
          deck.set({ kind: 'station', channel: tv.channel, take: anyTake() }),
      })),
    },
    {
      head: 'yours',
      choices: ownOnB
        ? yours(from => spec?.kind === 'picture' && mineFrom === from)
        : [
            {
              label: 'Your file…',
              chosen: spec?.kind === 'file',
              pick: () => bFile.current?.click(),
            },
            {
              label: 'Camera',
              chosen: spec?.kind === 'camera',
              pick: () => cameraOnB(deck, ownCut, setWarning),
            },
          ],
    },
  ]
  const hashTo = (id: string) =>
    id === story.id ? location.hash : storyHash(id)
  const pageTo = (to: Page) => (to === page ? location.hash : pageHash(to))
  const narrow = useMediaQuery('(max-width: 1000px)')
  // A narrow window may be scrolled down to the controls, and the next experiment
  // starts at the top.
  const openPage = (to: Page) => {
    if (to !== page) goTo(() => pageTo(to))
    if (narrow) window.scrollTo(0, 0)
  }
  const nextPage = PAGES[(PAGES.indexOf(page) + 1) % PAGES.length]!
  // A narrow window has no room for the sidebar and full screen leaves it out, so
  // the title becomes its menu.
  const storyBands: SetBand[] = [
    {
      head: null,
      choices: PAGES.map(to => ({
        label: to.name,
        chosen: to === page,
        pick: () => openPage(to),
      })),
    },
  ]
  const drumsDo = (act: (drums: Drums) => void) => () => {
    if (drumsRef.current !== null) act(drumsRef.current)
  }
  // The play button over the picture, with what it starts.
  const waiting =
    story.playsPicture === true
      ? sound.playing !== BENDER
      : story.restsInSilence === true && !sound.started
  const playOver = drumsDo(d =>
    d.toggleTrack(story.playsPicture === true ? BENDER : soundToPlay(d)),
  )
  const audioBands: SetBand[] = [
    {
      head: null,
      choices: [
        {
          label: 'off',
          chosen: sound.playing === null,
          pick: drumsDo(d => d.stop()),
        },
      ],
    },
    {
      head: 'loops',
      choices: [...TRACKS.map(t => t.name), STEPS_NAME].map((name, i) => ({
        label: name,
        chosen: sound.playing === i,
        pick: drumsDo(d => {
          if (d.playing !== i) d.toggleTrack(i)
        }),
      })),
    },
    {
      head: 'synth',
      choices: [
        {
          label: BENDER_NAME,
          chosen: sound.playing === BENDER,
          pick: drumsDo(d => {
            if (d.playing !== BENDER) d.toggleTrack(BENDER)
          }),
        },
      ],
    },
    {
      head: 'yours',
      choices: [
        ...(sound.ownName === ''
          ? []
          : [
              {
                label: sound.ownName,
                chosen: sound.playing === OWN,
                pick: drumsDo(d => {
                  if (d.playing !== OWN) d.toggleTrack(OWN)
                }),
              },
            ]),
        {
          label: 'Audio file…',
          chosen: false,
          pick: () => soundFile.current?.click(),
        },
        {
          label: 'Microphone',
          chosen: sound.playing === MIC,
          pick: drumsDo(d => {
            if (d.playing !== MIC) d.toggleTrack(MIC)
          }),
        },
        ...(CAN_SHARE_SOUND
          ? [
              {
                label: 'Shared tab…',
                chosen: false,
                pick: drumsDo(d => d.shareTab()),
              },
            ]
          : []),
      ],
    },
  ]

  const openFile = (file: File) => {
    const take = soundTaker.current
    if (take !== null && file.type.startsWith('audio/')) take(file)
    else own.openFile(file)
  }

  useEffect(() => {
    const next = ownOnB ? offered.current : mine.current
    if (next !== null) put(next)
    // oxlint-disable-next-line react/exhaustive-deps
  }, [ownOnB])

  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const file = e.clipboardData?.files[0]
      if (file !== undefined) openFile(file)
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  })

  useEffect(() => {
    document.title = `${page.name} · videoskillet lab`
  }, [page])

  const mineOnB = deck.spec?.kind === 'file' || deck.spec?.kind === 'camera'
  // The address bar has all that is on the set, so a reload, a shared link or a
  // return to the page brings back what the reader built. A set switched off is
  // written as it was lit.
  useEffect(() => {
    if (engine === null) return undefined
    const write = () => {
      keepParam(
        'board',
        boardParam(
          asSet || kept.current === null ? engine.getControls() : kept.current,
        ),
      )
      keepParam('clip', `${clipAt}`)
      keepParam('b', mineOnB ? OWN_ON_B : deckParam(deck.spec))
      keepParam(
        'a',
        backdrop === null ? null : BACKDROPS[backdrop]!.name.toLowerCase(),
      )
      for (const [id, slots] of session.modsByExperiment())
        keepParam(`m.${id}`, slots.length === 0 ? null : modsParam(slots))
    }
    write()
    const offControls = engine.subscribeControls(write)
    const offBay = session.bayFor(story.id).subscribe(write)
    return () => {
      offControls()
      offBay()
    }
  }, [engine, session, deck.spec, mineOnB, backdrop, story.id, clipAt, asSet])

  // The panel mounts only once the engine is up, so a linked board waits for both.
  useEffect(() => {
    if (engine === null) return undefined
    const timer = setTimeout(() => session.settle(), 0)
    return () => clearTimeout(timer)
  }, [engine, openKey, session])

  // The next experiment has the set to itself: a board at stock, or the one its
  // address brings. The reader's own video stays where it is, and so does a sound.
  const open = (id: string) => {
    session.startOver()
    const fits = boardFits(mineOnB)
    if (fits) restoreFrom(session, id)
    if (!mineOnB) deck.set(fits ? deckAsked() : null)
    setBackdrop(pictureAsked(STORIES.find(s => s.id === id)!))
  }
  const openRef = useRef(open)
  useEffect(() => {
    openRef.current = open
  })

  // Every control to stock, every patch cord out and deck B empty.
  const startOver = () => {
    stopGlides()
    session.startOver()
    deck.set(null)
    drumsRef.current?.stop()
    setMalletOnBeat(false)
    own.station()
    setRods(EARS_HOME)
    setBackdrop(backdropOf(story))
    flushParams()
    replaceHash(bareStoryHash(story.id))
    setRetries(r => ({ ...r, [story.id]: (r[story.id] ?? 0) + 1 }))
  }

  useAgentVerbs(engine, sound.name)

  useEffect(() => {
    labApi.stories = () => STORIES.map(({ id, name }) => ({ id, name }))
    window.vfLab = labApi
    return () => {
      window.vfLab = undefined
    }
  }, [])

  useEffect(() => {
    if (engine === null) return undefined
    const watcher = watcherOn(engine)
    labApi.watch = () => watcher.read()
    labApi.hit = slug => {
      const hit = hitBySlug(slug)
      if (hit === undefined)
        throw new Error(
          `No hit "${slug}": hits are ${labApi
            .hits()
            .map(h => h.slug)
            .join(', ')}`,
        )
      engine.playShot(shotOf(hit))
    }
    return () => {
      labApi.watch = undefined
      labApi.hit = undefined
    }
  }, [engine])

  useEffect(() => {
    const onHash = (e: HashChangeEvent) => {
      // The page is about to give way to the home page.
      if (atHome()) return
      const asked = readParam('code')
      if (asked !== null) setCode(asked === 'open')
      setClip(now => readParamAs('clip', CLIP, now))
      if (storyParams(e.oldURL) !== storyParams(e.newURL)) {
        stopGlides()
        const next = storyFromHash()
        // An edit of the settings of the experiment on screen opens it again from
        // them, on the board as it stands.
        if (next === shownId.current)
          setRetries(r => ({ ...r, [next]: (r[next] ?? 0) + 1 }))
        else openRef.current(next)
        setStoryId(next)
        setRods(readParamAs('ears', EARS, EARS_HOME))
        setWarning(null)
        setOn(true)
      }
      setMore(readParamAs('more', flagCodec, false))
      setMalletOnBeat(readParamAs('mallet', flagCodec, false))
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])

  const overButton = (
    <Button type="button" disabled={!on} onClick={startOver}>
      Start over
    </Button>
  )
  const appHref = () => {
    if (engine === null) return null
    flushParams()
    const spun = story.moving?.()
    const cycles = cyclesMoving()
    return appLink(
      {
        ...(asSet || kept.current === null
          ? engine.getControls()
          : kept.current),
        ...spun?.from,
        ...cycles.from,
      },
      document.baseURI,
      [...engine.getModSlots(), ...(spun?.slots ?? []), ...cycles.slots],
      {
        channel,
        take: clip,
        backdrop: backdrop === null ? null : BACKDROPS[backdrop]!.url,
        own: own.from,
        deck: deck.spec,
        beat: sound.playing !== null,
        caption: engine.getCaption(),
      },
    )
  }

  // A finished clip waits over the picture for its own buttons, because another
  // take would throw it away.
  const acts = [
    ...(engine === null || filming || film.shot !== null
      ? []
      : [{ label: 'Save a clip', act: film.press }]),
    ...(screen.filled
      ? []
      : [
          { label: 'Share this setup', act: shared.share },
          { label: code ? 'Hide the code' : 'Show the code', act: toggleCode },
        ]),
  ]

  return (
    <NoticeContext value={setWarning}>
      <CreditsLine value={credits}>
        <MoreContext value={more}>
          <div className={styles.lab} data-code={code ? 'open' : 'closed'}>
            <nav className={styles.sidebar} aria-label="Experiments">
              <a
                href="#"
                className={styles.toPictures}
                aria-label={`See all ${PAGES.length} pages of the lab`}
                onClick={plainClick(goHome)}
              >
                <svg
                  className={styles.flask}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M8.5 3h7M10 3v6.2L4.6 18.6A1.6 1.6 0 0 0 6 21h12a1.6 1.6 0 0 0 1.4-2.4L14 9.2V3M7 15h10" />
                </svg>
                <span className={styles.wide}>Lab</span>
                <span className={styles.narrow}>See all {PAGES.length}</span>
              </a>
              {narrow ? (
                <div className={styles.pageName}>
                  <SetMenu
                    tag="Pages"
                    name={page.name}
                    off={false}
                    disabled={false}
                    bands={storyBands}
                  />
                </div>
              ) : (
                <ul className={styles.stories}>
                  {PAGES.map(to => (
                    <li key={to.id}>
                      <a
                        href={pageTo(to)}
                        aria-current={to === page ? 'page' : undefined}
                        onClick={plainClick(() => openPage(to))}
                      >
                        {to.name}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              <a
                className={styles.next}
                href={pageTo(nextPage)}
                aria-label={`Next: ${nextPage.name}`}
                onClick={plainClick(() => openPage(nextPage))}
              >
                Next
              </a>
            </nav>
            <main
              ref={mainRef}
              id="experiment"
              className={styles.main}
              tabIndex={-1}
            >
              <header className={styles.storyHead}>
                {screen.filled ? null : <h1>{page.name}</h1>}
                <OnTheSet>
                  {screen.filled ? (
                    <SetMenu
                      tag="Lab"
                      name={page.name}
                      off={false}
                      disabled={false}
                      bands={storyBands}
                    />
                  ) : null}
                  <SetMenu
                    tag="Picture"
                    name={loading ? `${pictureName}…` : pictureName}
                    off={false}
                    disabled={!on}
                    bands={aBands}
                  />
                  {more ||
                  story.second === true ||
                  deck.spec !== null ||
                  emptied === openKey ? (
                    <SetMenu
                      tag="Picture 2"
                      name={deckBName(deck.spec) ?? 'off'}
                      off={deck.spec === null}
                      disabled={!on || engine === null}
                      bands={bBands}
                    />
                  ) : null}
                  <SetMenu
                    tag="Sound"
                    name={sound.name ?? 'off'}
                    off={sound.name === null}
                    disabled={!on || engine === null || Panel === undefined}
                    bands={audioBands}
                    calling={on && story.playsSound === true && !sound.started}
                  />
                  {coarse ? null : effectButton}
                  {coarse ? null : overButton}
                  {pictureKeys.fileInput}
                  <input
                    ref={bFile}
                    type="file"
                    accept="video/*"
                    aria-label="Your video for the second picture"
                    hidden
                    onChange={e => {
                      const picked = e.currentTarget.files?.[0]
                      e.currentTarget.value = ''
                      if (picked !== undefined)
                        deck.set({
                          kind: 'file',
                          url: URL.createObjectURL(picked),
                          cut: ownCut,
                        })
                    }}
                  />
                  <input
                    ref={soundFile}
                    type="file"
                    accept="audio/*,video/*"
                    aria-label="Your sound"
                    hidden
                    onChange={e => {
                      const picked = e.currentTarget.files?.[0]
                      e.currentTarget.value = ''
                      if (picked !== undefined)
                        drumsRef.current?.openOwn(picked)
                    }}
                  />
                </OnTheSet>
                <div ref={actionsRef} className={styles.headActions}>
                  {filming && !coarse ? filmButton : null}
                  {screen.filled && acts.length === 0 ? null : (
                    <KeepMenu said={shared.said} acts={acts}>
                      {screen.filled ? null : <ToApp appHref={appHref} />}
                    </KeepMenu>
                  )}
                  {screen.can ? (
                    <Button
                      type="button"
                      aria-keyshortcuts="F"
                      title={`${screen.filled ? 'Leave full screen' : 'Full screen'} (F)`}
                      onClick={screen.flip}
                    >
                      {screen.filled ? 'Leave full screen' : 'Full screen'}
                    </Button>
                  ) : null}
                </div>
              </header>
              <div
                ref={bodyRef}
                className={styles.body}
                data-ears-touched={earsTouched}
                onDragOver={e => e.preventDefault()}
                onDrop={e => {
                  const file = e.dataTransfer.files[0]
                  if (file !== undefined) {
                    e.preventDefault()
                    openFile(file)
                  }
                }}
              >
                <TvSet
                  bare={screen.filled}
                  antenna={
                    story.aerial === true
                      ? { ears, onEars: setEars }
                      : undefined
                  }
                  onPerch={setPerch}
                  power={{
                    on,
                    onPower: flipSet,
                  }}
                >
                  <div className={styles.stage}>
                    <canvas ref={canvasRef} className={styles.canvas} />
                    {fatal === null ? <Snow engine={engine} /> : null}
                    {engine === null ? null : backdrop === null ? (
                      <Footage
                        channel={channel}
                        take={clip}
                        onLoading={setLoading}
                        showPicture={show}
                        credited={ownOnB || own.from === 'station'}
                      />
                    ) : (
                      <>
                        <Backdrop
                          url={BACKDROPS[backdrop]!.url}
                          showPicture={show}
                        />
                        <Credit>
                          {BACKDROPS[backdrop]!.credit.title}:{' '}
                          <a href={BACKDROPS[backdrop]!.credit.url}>
                            {BACKDROPS[backdrop]!.credit.author}
                          </a>
                          <LicenceNote
                            licence={BACKDROPS[backdrop]!.credit.license}
                          />
                        </Credit>
                      </>
                    )}
                    {mallet.element}
                    {on && engine !== null && fatal === null && waiting ? (
                      <button
                        type="button"
                        className={styles.playOver}
                        onClick={playOver}
                      >
                        {story.playLabel ??
                          (story.playsPicture === true
                            ? 'Play the picture'
                            : 'Play the music')}
                      </button>
                    ) : null}
                    {engine === null ? null : (
                      <DeckBSource
                        engine={engine}
                        spec={deck.spec}
                        onVideo={setVideo}
                        onCutout={setCutout}
                      />
                    )}
                    {engine !== null && story.Stage !== undefined ? (
                      <story.Stage
                        key={`${story.id}-${retries[story.id] ?? 0}`}
                        engine={session.editorFor(story)}
                        bay={session.bayFor(story.id)}
                        showPicture={show}
                        channel={channel}
                        ears={ears}
                        on={on}
                        onWhack={onWhack}
                        onSoundFile={onSoundFile}
                        own={ownOnB ? onB : null}
                      />
                    ) : null}
                    {coarse && fatal === null && film.shot === null ? (
                      <div className={styles.clipOver}>
                        {filming ? (
                          filmButton
                        ) : (
                          <>
                            {effectButton}
                            {overButton}
                          </>
                        )}
                      </div>
                    ) : null}
                    <ClipCard clip={film} />
                    {rebuilding === null ? null : (
                      <p className={styles.notice}>Replacing the GPU device…</p>
                    )}
                    {warning === null ? null : (
                      <p className={styles.notice} role="status">
                        {warning}{' '}
                        {warning === PICTURE_FAILED ? (
                          <Button
                            type="button"
                            onClick={() => {
                              setWarning(null)
                              setRetries(r => ({
                                ...r,
                                [story.id]: (r[story.id] ?? 0) + 1,
                              }))
                              setClip(t => t + 1)
                            }}
                          >
                            Try again
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            onClick={() => setWarning(null)}
                          >
                            OK
                          </Button>
                        )}
                      </p>
                    )}
                    {fatal === null ? null : (
                      <div className={styles.fatal}>
                        <h2>{fatal.title}</h2>
                        <p>{fatal.body}</p>
                        {fatal.detail === undefined ? null : (
                          <details>
                            <summary>What the browser reported</summary>
                            <p>{fatal.detail}</p>
                          </details>
                        )}
                        {fatal.browserReload !== true &&
                        (fatal.kind === 'lost' || fatal.kind === 'hung') ? (
                          <Button
                            type="button"
                            onClick={() => location.reload()}
                          >
                            Reload the page
                          </Button>
                        ) : null}
                      </div>
                    )}
                  </div>
                </TvSet>
                <div className={styles.docs} inert={!on}>
                  {page.kinds.length === 1 ? null : (
                    <div className={styles.kinds}>
                      <ToggleButtonGroup
                        label={page.name}
                        options={page.kinds.map(kind => kind.name)}
                        value={page.kinds.findIndex(
                          kind => kind.id === story.id,
                        )}
                        onChange={i => goTo(() => hashTo(page.kinds[i]!.id))}
                      />
                    </div>
                  )}
                  {line === undefined ? null : (
                    <p className={styles.storyLine}>{line}</p>
                  )}
                  {engine !== null && Panel !== undefined ? (
                    <WithDrums
                      engine={engine}
                      level={on ? 1 : 0}
                      plain={effectOff}
                      onSound={onSound}
                      onDrums={drums => {
                        drumsRef.current = drums
                      }}
                    >
                      {drums => (
                        <Reopened value={session.reopening(story.id)}>
                          <DrumsContext value={drums}>
                            <DeckBContext value={deck}>
                              <Panel
                                key={`${story.id}-${retries[story.id] ?? 0}-panel`}
                                engine={session.editorFor(story)}
                                bay={session.bayFor(story.id)}
                                showPicture={show}
                                channel={channel}
                                ears={ears}
                                on={on}
                                plain={effectOff && on}
                                onWhack={onWhack}
                                onSoundFile={onSoundFile}
                                own={ownOnB ? onB : null}
                                onBackdrop={onBackdrop}
                              />
                            </DeckBContext>
                            <BeatMallet
                              beat={malletOnBeat}
                              live={on && !effectOff}
                              onBeat={to => {
                                setMalletOnBeat(to)
                                keepParamAs('mallet', flagCodec, false, to)
                              }}
                              land={mallet.land}
                              rest={mallet.rest}
                            />
                          </DrumsContext>
                        </Reopened>
                      )}
                    </WithDrums>
                  ) : null}
                  {engine === null ? null : (
                    <MoreButton
                      more={more}
                      onChange={to => {
                        setMore(to)
                        keepParamAs('more', flagCodec, false, to)
                      }}
                    />
                  )}
                  <PhotoCredits only={['Mallet']} />
                  <details className={styles.creditsFold}>
                    <summary>Credits</summary>
                    <p ref={setCredits} className={styles.credits} />
                  </details>
                </div>
              </div>
            </main>
            {code ? (
              <CodePanel
                engine={engine}
                id={story.id}
                source={source}
                onClose={toggleCode}
              />
            ) : null}
          </div>
        </MoreContext>
      </CreditsLine>
    </NoticeContext>
  )
}
