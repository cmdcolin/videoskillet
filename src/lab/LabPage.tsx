import { useEffect, useMemo, useRef, useState } from 'react'

import { EAR_LIMIT, EARS_AT_REST } from './aerial'
import { appLink } from './appLink'
import { useBackdrop } from './broadcast'
import { CodePanel, CodeToggle } from './CodePanel'
import { CreditsLine } from './creditsLine'
import { Footage } from './footage'
import {
  numberCodec,
  pointCodec,
  readParam,
  readParamAs,
  slugCodec,
  storyHash,
  storyParams,
  writeParam,
} from './hashParams'
import styles from './lab.module.css'
import { NoticeContext, PICTURE_FAILED } from './notice'
import { OnScreen, Stacked } from './onScreen'
import { useOwnPicture } from './ownPicture'
import { PictureChoice } from './PictureChoice'
import { usePictureKeys } from './pictureKeys'
import { switchOff, switchOn } from './power'
import { Rack } from './rack'
import { anyTake, SHOWS } from './shows'
import { STORIES } from './stories'
import { useMallet } from './stories/mallet'
import { PhotoCredits } from './stories/photoCredits'
import { resolveStory } from './storyAliases'
import { TvSet } from './TvSet'
import { useHashState } from './useHashState'
import { useLabEngine } from './useLabEngine'

import type { Controls } from '../core/controls'
import type { Ears } from './aerial'
import type { SourceKind } from './engineCode'
import type { Story } from './story'
import type { Picture } from './useLabEngine'

const GROUPS = [...new Set(STORIES.map(s => s.group))]

const CODE_KEY = 'lab-code'

const EAR = numberCodec(-EAR_LIMIT, EAR_LIMIT)
const EARS = pointCodec(EAR, EAR)
const EARS_HOME = { x: EARS_AT_REST.left, y: EARS_AT_REST.right }

const SHOW = slugCodec(SHOWS.map(s => s.slug))

const storyFromHash = () => {
  const asked = readParam('story')
  const { id, params } = resolveStory(asked ?? STORIES[0]!.id)
  const shown = STORIES.some(s => s.id === id) ? id : STORIES[0]!.id
  if (asked !== null && asked !== shown) {
    writeParam('story', shown)
    for (const [name, value] of Object.entries(params ?? {}))
      writeParam(name, value)
  }
  return shown
}

const BACKDROPS = STORIES.flatMap(s =>
  s.backdrop === undefined ? [] : [s.backdrop],
)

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

const backdropOf = (story: Story) =>
  story.backdrop === undefined ? null : BACKDROPS.indexOf(story.backdrop)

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
  const { engine, fatal, rebuilding, showPicture } = useLabEngine(canvasRef)
  const [storyId, setStoryId] = useState(storyFromHash)
  const [retries, setRetries] = useState<Readonly<Record<string, number>>>({})
  const story = STORIES.find(s => s.id === storyId) ?? STORIES[0]!
  const shownId = useRef(story.id)
  useEffect(() => {
    shownId.current = story.id
  }, [story.id])
  const rack = useMemo(
    () => (engine === null ? null : new Rack(engine)),
    [engine],
  )
  // The experiments running, in the order the reader opened them, each marked
  // with whether others were running when it joined.
  const [joined, setJoined] = useState<
    readonly { id: string; over: boolean }[]
  >([{ id: story.id, over: false }])
  const racked = joined.map(j => j.id)
  const [backdrop, setBackdrop] = useState(() => backdropOf(story))
  const shownBackdrops = BACKDROPS.filter((_, i) =>
    STORIES.some(s => racked.includes(s.id) && s.backdrop === BACKDROPS[i]),
  )
  const [rods, setRods] = useHashState('ears', EARS, EARS_HOME)
  const ears = useMemo(() => ({ left: rods.x, right: rods.y }), [rods])
  const [earsTouched, setEarsTouched] = useState(false)
  const setEars = ({ left, right }: Ears) => {
    setEarsTouched(true)
    setRods({ x: left, y: right })
  }
  const [station, setStation] = useHashState('show', SHOW, 0)
  const [clip, setClip] = useState(anyTake)
  const [loading, setLoading] = useState(false)
  const { channel } = SHOWS[station]!
  const [on, setOn] = useState(true)
  const [perch, setPerch] = useState<HTMLElement | null>(null)
  const [credits, setCredits] = useState<HTMLElement | null>(null)
  const [menu, setMenu] = useState(false)
  const [warning, setWarning] = useState<string | null>(null)
  const [code, setCode] = useState(codeOpenAtStart)
  const [source, setSource] = useState<SourceKind>('image')
  const ownOnB = story.ownOnB === true
  // Only the experiment on screen hears the mallet.
  const whacks = useRef(new Map<string, Set<() => void>>())
  const onWhackFor = (id: string) => (heard: () => void) => {
    const heardBy = whacks.current.get(id) ?? new Set()
    whacks.current.set(id, heardBy)
    heardBy.add(heard)
    return () => {
      heardBy.delete(heard)
    }
  }
  const soundTaker = useRef<((file: File) => void) | null>(null)
  const onSoundFile = (take: (file: File) => void) => {
    soundTaker.current = take
    return () => {
      if (soundTaker.current === take) soundTaker.current = null
    }
  }
  const mallet = useMallet(perch, () => {
    if (on) for (const heard of whacks.current.get(storyId) ?? []) heard()
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing =
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      const chord = e.metaKey || e.ctrlKey || e.altKey
      if (!typing && !chord && e.key.toLowerCase() === 'w') {
        mallet.swing()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const kept = useRef<Controls | null>(null)
  const glides = useRef<(() => void)[]>([])

  const stopGlides = () => {
    for (const stop of glides.current) stop()
    glides.current = []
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
        glides.current = switchOn(engine, kept.current)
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

  const own = useOwnPicture(picture => {
    mine.current = picture
    setOnB(picture)
    const next = ownOnB ? null : (picture ?? offered.current)
    if (next !== null) put(next)
  }, setWarning)
  const pictureKeys = usePictureKeys(own)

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
    document.title = `${story.name} · videoskillet lab`
  }, [story.name])

  useEffect(() => {
    rack?.bringUp(story.id)
  }, [rack, story.id])

  // Every experiment the reader opens joins the rack and stays running behind
  // the one on screen, so the picture carries on from one to the next. One
  // that brings its own picture puts it on the set as it joins.
  const join = (id: string) => {
    if (joined.some(j => j.id === id)) return
    setJoined(js => [...js, { id, over: js.length > 0 }])
    const brought = STORIES.find(s => s.id === id)
    const picture = brought === undefined ? null : backdropOf(brought)
    if (picture !== null) setBackdrop(picture)
  }
  const joinRef = useRef(join)
  useEffect(() => {
    joinRef.current = join
  })

  const takeOut = (id: string) => {
    setJoined(js => js.filter(j => j.id !== id))
    rack?.drop(id)
    const brought = STORIES.find(s => s.id === id)?.backdrop
    if (brought !== undefined && backdrop === BACKDROPS.indexOf(brought))
      setBackdrop(null)
  }

  useEffect(() => {
    const onHash = (e: HashChangeEvent) => {
      const asked = readParam('code')
      if (asked !== null) setCode(asked === 'open')
      if (storyParams(e.oldURL) !== storyParams(e.newURL)) {
        stopGlides()
        const next = storyFromHash()
        // An edit of the settings of the experiment on screen opens it afresh
        // from them; another experiment carries on from where it was left.
        if (next === shownId.current)
          setRetries(r => ({ ...r, [next]: (r[next] ?? 0) + 1 }))
        setStoryId(next)
        joinRef.current(next)
        setRods(readParamAs('ears', EARS, EARS_HOME))
        setWarning(null)
        setOn(true)
      }
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])

  return (
    <NoticeContext value={setWarning}>
      <CreditsLine value={credits}>
        <div className={styles.lab} data-code={code ? 'open' : 'closed'}>
          <nav className={styles.sidebar} aria-label="Experiments">
            <div className={styles.sideHead}>
              <p className={styles.title}>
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
                Lab
              </p>
              <button
                type="button"
                className={styles.menuToggle}
                aria-expanded={menu}
                aria-controls="lab-stories"
                onClick={() => setMenu(m => !m)}
              >
                Experiments
              </button>
            </div>
            <p className={styles.lede}>
              Standalone uses of the videoskillet engine.
            </p>
            <div id="lab-stories" className={styles.groups} data-open={menu}>
              {GROUPS.map(group => (
                <div key={group} className={styles.group}>
                  <h2 className={styles.groupTitle}>{group}</h2>
                  <ul className={styles.stories}>
                    {STORIES.filter(s => s.group === group).map(s => (
                      <li key={s.id} className={styles.storyItem}>
                        <a
                          href={storyHash(s.id)}
                          aria-current={s.id === story.id ? 'page' : undefined}
                          onClick={e => {
                            e.preventDefault()
                            location.hash = storyHash(s.id)
                            setMenu(false)
                          }}
                        >
                          <span className={styles.storyName}>{s.name}</span>
                        </a>
                        {racked.includes(s.id) && s.id !== story.id ? (
                          <button
                            type="button"
                            className={styles.racked}
                            aria-label={`Take ${s.name} out`}
                            title={`Running. Take ${s.name} out`}
                            onClick={() => takeOut(s.id)}
                          />
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </nav>
          <main id="experiment" className={styles.main} tabIndex={-1}>
            <header className={styles.storyHead}>
              <h1>{story.name}</h1>
              <CodeToggle open={code} onToggle={toggleCode} />
            </header>
            <div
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
                antenna={
                  story.aerial === true ? { ears, onEars: setEars } : undefined
                }
                onPerch={setPerch}
                picker={
                  <PictureChoice
                    story={story}
                    own={own}
                    keys={pictureKeys}
                    station={station}
                    clip={clip}
                    backdrops={shownBackdrops.map(b => b.name)}
                    backdrop={
                      backdrop === null
                        ? null
                        : shownBackdrops.indexOf(BACKDROPS[backdrop]!)
                    }
                    loading={loading}
                    onStation={setStation}
                    onClip={setClip}
                    onBackdrop={i =>
                      setBackdrop(
                        i === null
                          ? null
                          : BACKDROPS.indexOf(shownBackdrops[i]!),
                      )
                    }
                  />
                }
                appHref={() =>
                  engine === null
                    ? null
                    : appLink(
                        on || kept.current === null
                          ? engine.getControls()
                          : kept.current,
                        document.baseURI,
                      )
                }
                power={{
                  on,
                  onPower: flipSet,
                }}
              >
                <div className={styles.stage}>
                  <canvas ref={canvasRef} className={styles.canvas} />
                  {engine === null ? null : backdrop === null ? (
                    <Footage
                      channel={channel}
                      take={clip}
                      onLoading={setLoading}
                      showPicture={show}
                    />
                  ) : (
                    <Backdrop
                      url={BACKDROPS[backdrop]!.url}
                      showPicture={show}
                    />
                  )}
                  {mallet.element}
                  {rack !== null && story.Stage !== undefined ? (
                    <story.Stage
                      key={`${story.id}-${retries[story.id] ?? 0}`}
                      engine={rack.engineFor(story.id)}
                      showPicture={show}
                      channel={channel}
                      ears={ears}
                      on={on}
                      onWhack={onWhackFor(story.id)}
                      onSoundFile={onSoundFile}
                      own={ownOnB ? onB : null}
                    />
                  ) : null}
                  {rebuilding === null ? null : (
                    <p className={styles.notice}>Replacing the GPU device…</p>
                  )}
                  {warning === null ? null : (
                    <p className={styles.notice} role="status">
                      {warning}{' '}
                      {warning === PICTURE_FAILED ? (
                        <button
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
                        </button>
                      ) : (
                        <button type="button" onClick={() => setWarning(null)}>
                          OK
                        </button>
                      )}
                    </p>
                  )}
                  {fatal === null ? null : (
                    <div className={styles.fatal}>
                      <h2>{fatal.title}</h2>
                      <p>{fatal.body}</p>
                    </div>
                  )}
                </div>
              </TvSet>
              <div className={styles.docs} inert={!on}>
                {rack === null
                  ? null
                  : racked.map(id => {
                      const s = STORIES.find(t => t.id === id)
                      if (s?.Panel === undefined) return null
                      const here = id === story.id
                      return (
                        <OnScreen
                          key={`${id}-${retries[id] ?? 0}`}
                          value={here}
                        >
                          <div
                            className={here ? styles.onScreen : styles.behind}
                          >
                            <Stacked
                              value={joined.some(j => j.id === id && j.over)}
                            >
                              <s.Panel
                                engine={rack.engineFor(id)}
                                showPicture={show}
                                channel={channel}
                                ears={ears}
                                on={on}
                                onWhack={onWhackFor(id)}
                                onSoundFile={onSoundFile}
                                own={s.ownOnB === true ? onB : null}
                              />
                            </Stacked>
                          </div>
                        </OnScreen>
                      )
                    })}
                <PhotoCredits only={['Mallet']} />
                <p ref={setCredits} className={styles.credits} />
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
      </CreditsLine>
    </NoticeContext>
  )
}
