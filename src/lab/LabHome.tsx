import { useEffect } from 'react'

import { publicUrl } from '../publicUrl'
import { forgetStories } from './hashParams'
import styles from './home.module.css'
import { labApi } from './labApi'
import { singleHash, SINGLES } from './singles'

// A tile opens on the experiment as its picture has it, so nothing the reader set
// up in an experiment before it comes along.
const open = (hash: string) => {
  forgetStories()
  window.scrollTo(0, 0)
  location.hash = hash
}

// The lab's home page: one picture for each experiment, taken in it.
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
        {SINGLES.map((single, i) => {
          const hash = singleHash(single)
          return (
            <li key={single.id}>
              <a
                href={hash}
                className={styles.tile}
                onClick={e => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                  e.preventDefault()
                  open(hash)
                }}
              >
                <img
                  src={publicUrl(`lab/stills/${single.id}.webp`)}
                  alt=""
                  width="960"
                  height="768"
                  loading={i < 9 ? 'eager' : 'lazy'}
                  decoding="async"
                />
                <span className={styles.name}>{single.name}</span>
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
