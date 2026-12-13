import { useEffect, useRef, useState } from 'react'

import { EARS_AT_REST } from './aerial'
import { appLink } from './appLink'
import { CodePanel, CodeToggle } from './CodePanel'
import { readParam, storyHash, storyParams, writeParam } from './hashParams'
import styles from './lab.module.css'
import { NoticeContext, PICTURE_FAILED } from './notice'
import { useOwnPicture } from './ownPicture'
import { PictureChoice } from './PictureChoice'
import { switchOff, switchOn } from './power'
import { STORIES } from './stories'
import { useMallet } from './stories/mallet'
import { resolveStory } from './storyAliases'
import { TvSet } from './TvSet'
import { useLabEngine } from './useLabEngine'

import type { Controls } from '../core/controls'
import type { SourceKind } from './engineCode'
import type { Picture } from './useLabEngine'
import type { SetStateAction } from 'react'

const GROUPS = [...new Set(STORIES.map(s => s.group))]

const CODE_KEY = 'lab-code'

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

const codeOpenAtStart = () => {
  const asked = readParam('code')
  return asked === null
    ? localStorage.getItem(CODE_KEY) === 'open'
    : asked === 'open'
}

export function LabPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { engine, fatal, rebuilding, showPicture } = useLabEngine(canvasRef)
  const [storyId, setStoryId] = useState(storyFromHash)
  const [visit, setVisit] = useState(0)
  const story = STORIES.find(s => s.id === storyId) ?? STORIES[0]!
  const [ears, setEars] = useState(EARS_AT_REST)
  const [on, setOn] = useState(true)
  const [sound, setSound] = useState(false)
  const [perch, setPerch] = useState<HTMLElement | null>(null)
  const [note, setNote] = useState<HTMLElement | null>(null)
  const [menu, setMenu] = useState(false)
  const [warning, setWarning] = useState<string | null>(null)
  const [code, setCode] = useState(codeOpenAtStart)
  const [source, setSource] = useState<SourceKind>('image')
  const drives = story.drivesSet === true
  const whacks = useRef<Set<() => void>>(new Set())
  const onWhack = (heard: () => void) => {
    whacks.current.add(heard)
    return () => {
      whacks.current.delete(heard)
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

  const portrait = useRef<ImageBitmap | null>(null)
  const portraitTimer = useRef(0)
  const offered = useRef<Picture | null>(null)
  const mine = useRef<Picture | null>(null)

  const put = (picture: Picture) => {
    setSource(picture.kind)
    showPicture(picture)
  }

  const show = (picture: Picture) => {
    clearTimeout(portraitTimer.current)
    offered.current = picture
    if (mine.current === null) put(picture)
  }

  const own = useOwnPicture(picture => {
    mine.current = picture
    const next = picture ?? offered.current
    if (next !== null) put(next)
  }, setWarning)

  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const file = e.clipboardData?.files[0]
      if (file !== undefined) own.openFile(file)
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  })

  const showPortrait = (graceMs = 0) => {
    clearTimeout(portraitTimer.current)
    portraitTimer.current = window.setTimeout(() => {
      if (portrait.current !== null)
        show({ kind: 'image', bitmap: portrait.current })
    }, graceMs)
  }

  useEffect(() => {
    void fetch(new URL('lighthouse.webp', document.baseURI))
      .then(r => r.blob())
      .then(blob => createImageBitmap(blob))
      .then(bitmap => {
        portrait.current = bitmap
        if (offered.current === null) show({ kind: 'image', bitmap })
      })
      .catch(() => setWarning(PICTURE_FAILED))
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])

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
        setWarning(null)
        setOn(true)
      }
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  return (
    <NoticeContext value={setWarning}>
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
        <main className={styles.main}>
          <header className={styles.storyHead}>
            <h1>{story.name}</h1>
            <CodeToggle open={code} onToggle={toggleCode} />
          </header>
          <div
            className={styles.body}
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              const file = e.dataTransfer.files[0]
              if (file !== undefined) {
                e.preventDefault()
                own.openFile(file)
              }
            }}
          >
            <TvSet
              antenna={drives ? { ears, onEars: setEars } : undefined}
              onPerch={setPerch}
              onNote={setNote}
              picker={<PictureChoice own={own} />}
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
                    showPortrait={showPortrait}
                    ears={ears}
                    on={on}
                    setOn={power}
                    sound={sound}
                    setSound={setSound}
                    perch={perch}
                    note={note}
                    onWhack={onWhack}
                  />
                ) : null}
                {rebuilding === null ? null : (
                  <p className={styles.notice}>Replacing the GPU device…</p>
                )}
                {warning === null ? null : (
                  <p className={styles.notice} role="status">
                    {warning}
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
                  showPortrait={showPortrait}
                  ears={ears}
                  on={on}
                  setOn={power}
                  sound={sound}
                  setSound={setSound}
                  perch={perch}
                  note={note}
                  onWhack={onWhack}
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
    </NoticeContext>
  )
}
