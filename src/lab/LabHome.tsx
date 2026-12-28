import { useEffect } from 'react'

import { publicUrl } from '../publicUrl'
import { pageHash } from './hashParams'
import styles from './home.module.css'
import { labApi } from './labApi'
import { plainClick } from './plainClick'
import { PAGES, SINGLES } from './singles'

const open = (hash: string) => {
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
        {PAGES.map((page, i) => {
          const { id, name } = page
          const hash = pageHash(page)
          return (
            <li key={id}>
              <a
                href={hash}
                className={styles.tile}
                onClick={plainClick(() => open(hash))}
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
