import { useEffect, useMemo, useRef, useState } from 'react'

import { EAR_LIMIT, EARS_AT_REST } from './aerial'
import { appLink } from './appLink'
import { CodePanel, CodeToggle } from './CodePanel'
import { CreditsLine } from './creditsLine'
import {
  numberCodec,
  pointCodec,
  readParam,
  readParamAs,
  storyHash,
  storyParams,
  writeParam,
} from './hashParams'
import styles from './lab.module.css'
import { NoticeContext, PICTURE_FAILED } from './notice'
import { useOwnPicture } from './ownPicture'
import { PictureChoice } from './PictureChoice'
import { usePictureKeys } from './pictureKeys'
import { switchOff, switchOn } from './power'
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
import type { Picture } from './useLabEngine'
import type { SetStateAction } from 'react'

const GROUPS = [...new Set(STORIES.map(s => s.group))]

const CODE_KEY = 'lab-code'

const EAR = numberCodec(-EAR_LIMIT, EAR_LIMIT)
const EARS = pointCodec(EAR, EAR)
const EARS_HOME = { x: EARS_AT_REST.left, y: EARS_AT_REST.right }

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
  const [visit, setVisit] = useState(0)
  const story = STORIES.find(s => s.id === storyId) ?? STORIES[0]!
  const [rods, setRods] = useHashState('ears', EARS, EARS_HOME)
  const ears = useMemo(() => ({ left: rods.x, right: rods.y }), [rods])
  const [earsTouched, setEarsTouched] = useState(false)
  const setEars = ({ left, right }: Ears) => {
    setEarsTouched(true)
    setRods({ x: left, y: right })
  }
  const [on, setOn] = useState(true)
  const [sound, setSound] = useState(false)
  const [perch, setPerch] = useState<HTMLElement | null>(null)
  const [note, setNote] = useState<HTMLElement | null>(null)
  const [credits, setCredits] = useState<HTMLElement | null>(null)
  const [menu, setMenu] = useState(false)
  const [warning, setWarning] = useState<string | null>(null)
  const [code, setCode] = useState(codeOpenAtStart)
  const [source, setSource] = useState<SourceKind>('image')
  const drives = story.drivesSet === true
  const ownOnB = story.ownOnB === true
  const whacks = useRef<Set<() => void>>(new Set())
  const onWhack = (heard: () => void) => {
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
  const mallet = useMallet(drives ? null : perch, () => {
    if (on) for (const heard of whacks.current) heard()
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing =
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      const chord = e.metaKey || e.ctrlKey || e.altKey
      if (!drives && !typing && !chord && e.key.toLowerCase() === 'w') {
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

  const power = (next: SetStateAction<boolean>) => {
    const turning = typeof next === 'function' ? next(on) : next
    if (on && !turning && engine !== null) kept.current = engine.getControls()
    setOn(next)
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
    if (!ownOnB && mine.current !== null) put(mine.current)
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
    const onHash = (e: HashChangeEvent) => {
      const asked = readParam('code')
      if (asked !== null) setCode(asked === 'open')
      if (storyParams(e.oldURL) !== storyParams(e.newURL)) {
        stopGlides()
        setVisit(v => v + 1)
        setStoryId(storyFromHash())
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
                      <li key={s.id}>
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
                  drives || story.aerial === true
                    ? { ears, onEars: setEars }
                    : undefined
                }
                onPerch={setPerch}
                onNote={setNote}
                picker={<PictureChoice own={own} keys={pictureKeys} />}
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
                ownPicture={own.from !== 'station'}
                power={{
                  on,
                  onPower: () => {
                    if (drives) {
                      power(o => !o)
                      setSound(true)
                    } else {
                      flipSet()
                    }
                  },
                }}
              >
                <div className={styles.stage}>
                  <canvas ref={canvasRef} className={styles.canvas} />
                  {mallet.element}
                  {engine !== null && story.Stage !== undefined ? (
                    <story.Stage
                      key={`${story.id}-${visit}`}
                      engine={engine}
                      showPicture={show}
                      ears={ears}
                      on={on}
                      setOn={power}
                      sound={sound}
                      setSound={setSound}
                      perch={perch}
                      note={note}
                      onWhack={onWhack}
                      onSoundFile={onSoundFile}
                      own={ownOnB ? onB : null}
                      stepPicture={pictureKeys.step}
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
                            setVisit(v => v + 1)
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
              <div className={styles.docs} inert={!drives && !on}>
                {engine !== null && story.Panel !== undefined ? (
                  <story.Panel
                    key={`${story.id}-${visit}-panel`}
                    engine={engine}
                    showPicture={show}
                    ears={ears}
                    on={on}
                    setOn={power}
                    sound={sound}
                    setSound={setSound}
                    perch={perch}
                    note={note}
                    onWhack={onWhack}
                    onSoundFile={onSoundFile}
                    own={ownOnB ? onB : null}
                    stepPicture={pictureKeys.step}
                  />
                ) : null}
                <details key={story.id} className={styles.about}>
                  <summary>How it works</summary>
                  {story.says.split('\n\n').map(paragraph => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                  {story.reading === undefined ? null : (
                    <>
                      <h3 className={styles.readingTitle}>Read more</h3>
                      <ul className={styles.reading}>
                        {story.reading.map(r => (
                          <li key={r.url}>
                            <a href={r.url} target="_blank" rel="noreferrer">
                              {r.title}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </details>
                {drives ? null : <PhotoCredits only={['Mallet']} />}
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
