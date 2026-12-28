import { useEffect } from 'react'

import { publicUrl } from '../publicUrl'
import { forgetStory } from './hashParams'
import styles from './home.module.css'
import { labApi } from './labApi'
import { PAGES, singleHash, SINGLES } from './singles'

// A tile opens on the experiment as its picture has it, so what the reader last did
// there goes.
const open = (id: string, hash: string) => {
  forgetStory(id)
  window.scrollTo(0, 0)
  location.hash = hash
}

// The lab's home page: one picture for each page, taken on it.
export function LabHome() {
  useEffect(() => {
    document.title = 'videoskillet lab'
    labApi.stories = () => SINGLES.map(({ id, name }) => ({ id, name }))
    window.vfLab = labApi
    return () => {
      window.vfLab = undefined
    }
  }, [])

  return (
    <main id="experiment" className={styles.home} tabIndex={-1}>
      <h1>Pick a way to wreck the picture</h1>
      <ul className={styles.wall} aria-label="Experiments">
        {PAGES.map(({ id, name }, i) => {
          const hash = singleHash(SINGLES.find(s => s.id === id)!)
          return (
            <li key={id}>
              <a
                href={hash}
                className={styles.tile}
                onClick={e => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                  e.preventDefault()
                  open(id, hash)
                }}
              >
                <img
                  src={publicUrl(`lab/stills/${id}.webp`)}
                  alt=""
                  width="960"
                  height="768"
                  loading={i < 9 ? 'eager' : 'lazy'}
                  decoding="async"
                />
                <span className={styles.name}>{name}</span>
              </a>
            </li>
          )
        })}
      </ul>
      <p className={styles.foot}>
        <a href="/#gallery">Presets for the app</a>
        <a href="/credits/">Footage and photo credits</a>
      </p>
    </main>
  )
}
