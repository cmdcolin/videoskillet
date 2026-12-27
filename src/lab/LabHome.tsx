import { useEffect, useRef } from 'react'

import { publicUrl } from '../publicUrl'
import { forgetStories } from './hashParams'
import styles from './home.module.css'
import { labApi } from './labApi'
import { singleHash, SINGLES } from './singles'
import { anyStackHash, stackHash, STACKS } from './stacks'

import type { ComponentPropsWithRef } from 'react'

// A look from the gallery, which opens outside the lab. The page hands them in,
// because the lab builds on src/core alone.
export interface Look {
  name: string
  still: string
  href: string
}

export interface Gallery {
  // Where a look opens: the app, or the camera on a phone.
  opensIn: 'app' | 'camera'
  looks: readonly Look[]
}

// A tile opens on the look in its picture, so nothing the reader set up in an
// experiment before it comes along.
const open = (hash: string) => {
  forgetStories()
  window.scrollTo(0, 0)
  location.hash = hash
}

function Opens({
  hash,
  children,
  ...rest
}: { hash: string } & ComponentPropsWithRef<'a'>) {
  return (
    <a
      {...rest}
      href={hash}
      onClick={e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        open(hash)
      }}
    >
      {children}
    </a>
  )
}

function Picture({ still, name }: { still: string; name: string }) {
  return (
    <>
      <img
        src={still}
        alt=""
        width="960"
        height="768"
        loading="lazy"
        decoding="async"
      />
      <span className={styles.name}>{name}</span>
    </>
  )
}

export function LabHome({ gallery }: { gallery: Gallery }) {
  // One that is also a preset of the lab's is listed once, as the lab's.
  const looks = gallery.looks.filter(l => !STACKS.some(s => s.name === l.name))
  const singles = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    document.title = 'videoskillet lab'
    labApi.stories = () => [
      { id: 'stack', name: 'Stacked effects' },
      ...SINGLES.map(({ id, name }) => ({ id, name })),
    ]
    window.vfLab = labApi
    return () => {
      window.vfLab = undefined
    }
  }, [])

  return (
    <main id="experiment" className={styles.home} tabIndex={-1}>
      <header className={styles.head}>
        <h1>Pick a way to wreck the picture</h1>
        <div className={styles.ways}>
          {/* A link would put its #name in the address, where the lab keeps the
              experiment. */}
          <button
            type="button"
            className={styles.toSingles}
            onClick={() => {
              singles.current?.scrollIntoView()
              singles.current?.focus({ preventScroll: true })
            }}
          >
            One circuit at a time
          </button>
          <button
            type="button"
            className={styles.surprise}
            onClick={() => open(anyStackHash())}
          >
            Surprise me
          </button>
        </div>
      </header>
      <ul className={styles.own} aria-label="Lab presets">
        {STACKS.map(stack => (
          <li key={stack.slug}>
            <Opens hash={stackHash(stack)} className={styles.tile}>
              <Picture still={publicUrl(stack.still)} name={stack.name} />
            </Opens>
          </li>
        ))}
      </ul>
      <h2 className={styles.elsewhere}>
        More presets, which open in the {gallery.opensIn}
      </h2>
      <ul className={styles.wall} aria-label="Gallery presets">
        {looks.map(({ name, still, href }) => (
          <li key={name}>
            <a href={href} className={styles.tile}>
              <Picture still={still} name={name} />
            </a>
          </li>
        ))}
      </ul>
      <section className={styles.singles}>
        <h2 ref={singles} tabIndex={-1}>
          One circuit at a time
        </h2>
        <ul>
          {SINGLES.map(single => (
            <li key={single.id}>
              <Opens hash={singleHash(single)} className={styles.single}>
                <b>{single.name}</b>
                {single.line}
              </Opens>
            </li>
          ))}
        </ul>
      </section>
      <p className={styles.credits}>
        <a href="/credits/">Footage and photo credits</a>
      </p>
    </main>
  )
}
