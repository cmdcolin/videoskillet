import { useEffect, useRef, useState } from 'react'

import { EARS_AT_REST } from './aerial'
import styles from './lab.module.css'
import { STORIES } from './stories'
import { TvSet } from './TvSet'
import { useLabEngine } from './useLabEngine'

const storyFromHash = () =>
  new URLSearchParams(location.hash.slice(1)).get('story') ?? STORIES[0]!.id

export function LabPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { engine, fatal, rebuilding, showPicture } = useLabEngine(canvasRef)
  const [storyId, setStoryId] = useState(storyFromHash)
  const story = STORIES.find(s => s.id === storyId) ?? STORIES[0]!
  const [ears, setEars] = useState(EARS_AT_REST)
  const [on, setOn] = useState(true)
  const [sound, setSound] = useState(false)
  const drives = story.drivesSet === true

  const portrait = useRef<ImageBitmap | null>(null)
  const showPortrait = () => {
    if (portrait.current !== null)
      showPicture({ kind: 'image', bitmap: portrait.current })
  }

  useEffect(() => {
    void fetch(new URL('lighthouse.webp', document.baseURI))
      .then(r => r.blob())
      .then(blob => createImageBitmap(blob))
      .then(bitmap => {
        portrait.current = bitmap
        showPicture({ kind: 'image', bitmap })
      })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])

  useEffect(() => {
    const onHash = () => {
      setStoryId(storyFromHash())
      setOn(true)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  return (
    <div className={styles.lab}>
      <nav className={styles.sidebar}>
        <a className={styles.home} href="../">
          videoskillet
        </a>
        <h1 className={styles.title}>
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
        </h1>
        <p className={styles.lede}>
          Small experiments that use the videoskillet engine on its own.
        </p>
        <ul className={styles.stories}>
          {STORIES.map(s => (
            <li key={s.id}>
              <a href={`#story=${s.id}`} aria-current={s.id === story.id}>
                {s.name}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <main className={styles.main}>
        <TvSet
          antenna={drives ? { ears, onEars: setEars } : undefined}
          power={
            drives
              ? {
                  on,
                  onPower: () => {
                    setOn(o => !o)
                    setSound(true)
                  },
                }
              : undefined
          }
        >
          <div className={styles.stage}>
            <canvas ref={canvasRef} className={styles.canvas} />
            {engine !== null && story.Stage !== undefined ? (
              <story.Stage
                key={story.id}
                engine={engine}
                showPicture={showPicture}
                showPortrait={showPortrait}
                ears={ears}
                on={on}
                setOn={setOn}
                sound={sound}
                setSound={setSound}
              />
            ) : null}
            {rebuilding === null ? null : (
              <p className={styles.notice}>Replacing the GPU device…</p>
            )}
            {fatal === null ? null : (
              <div className={styles.fatal}>
                <h2>{fatal.title}</h2>
                <p>{fatal.body}</p>
              </div>
            )}
          </div>
        </TvSet>
        <section className={styles.docs}>
          <h2>{story.name}</h2>
          {engine !== null && story.Panel !== undefined ? (
            <story.Panel
              key={`${story.id}-panel`}
              engine={engine}
              showPicture={showPicture}
              showPortrait={showPortrait}
              ears={ears}
              on={on}
              setOn={setOn}
              sound={sound}
              setSound={setSound}
            />
          ) : null}
          <p>{story.hint}</p>
          <details key={story.id} className={styles.about}>
            <summary>How it works</summary>
            <p>{story.says}</p>
            <p className={styles.calls}>
              {story.calls.map(c => (
                <code key={c}>{c}</code>
              ))}
            </p>
          </details>
        </section>
      </main>
    </div>
  )
}
