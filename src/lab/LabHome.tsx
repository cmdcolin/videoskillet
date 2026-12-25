import { useEffect, useRef, useState } from 'react'

import { forgetStories } from './hashParams'
import styles from './home.module.css'
import { labApi } from './labApi'
import { clipOf, FRONT, REST, stillOf, tileHash, TILES } from './tiles'

import type { Tile } from './tiles'

const asks = (media: string) => window.matchMedia(media).matches

// A tile opens on the look in its picture, so nothing the reader set up in an
// experiment before it comes along.
const open = (tile: Tile) => {
  forgetStories()
  window.scrollTo(0, 0)
  location.hash = tileHash(tile)
}

// Whether the tile is where a reader is looking: anywhere on screen for a
// mouse, and across the middle of it for a finger, which has no hover.
function useInView(middle: boolean) {
  const ref = useRef<HTMLAnchorElement>(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (el === null) return undefined
    const seen = new IntersectionObserver(
      entries => setInView(entries.at(-1)?.isIntersecting === true),
      { rootMargin: middle ? '-35% 0px' : '0px' },
    )
    seen.observe(el)
    return () => seen.disconnect()
  }, [middle])
  return { ref, inView }
}

function TileLink({ tile, front }: { tile: Tile; front: boolean }) {
  const [coarse] = useState(() => asks('(pointer: coarse)'))
  const [still] = useState(() => asks('(prefers-reduced-motion: reduce)'))
  const { ref, inView } = useInView(coarse)
  const [pointed, setPointed] = useState(false)
  const [moving, setMoving] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  // Pointing at a tile plays it whatever the motion setting says, because the
  // reader did that.
  const plays = pointed || (!still && inView && (front || coarse))

  useEffect(() => {
    const el = video.current
    if (el === null || !plays) return undefined
    let live = true
    if (el.src === '') el.src = clipOf(tile)
    // The picture stays up until the clip has a frame to put over it, and for
    // good if the clip does not load.
    el.play().then(
      () => {
        if (live) setMoving(true)
      },
      () => {},
    )
    return () => {
      live = false
      el.pause()
      setMoving(false)
    }
  }, [plays, tile])

  return (
    <a
      ref={ref}
      href={tileHash(tile)}
      className={styles.tile}
      data-moving={moving}
      onClick={e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        open(tile)
      }}
      onPointerEnter={e => setPointed(e.pointerType === 'mouse')}
      onPointerLeave={() => setPointed(false)}
      onFocus={e => setPointed(e.currentTarget.matches(':focus-visible'))}
      onBlur={() => setPointed(false)}
    >
      <span className={styles.screen}>
        <img
          src={stillOf(tile)}
          alt=""
          width="480"
          height="360"
          loading={front ? 'eager' : 'lazy'}
          decoding="async"
        />
        <video ref={video} muted loop playsInline preload="none" aria-hidden />
        {tile.sound === true ? (
          <span className={styles.sound}>Plays music</span>
        ) : null}
      </span>
      <span className={styles.name}>{tile.name}</span>
      <span className={styles.line}>{tile.line}</span>
    </a>
  )
}

export function LabHome() {
  useEffect(() => {
    document.title = 'videoskillet lab'
    labApi.stories = () => TILES.map(({ id, name }) => ({ id, name }))
    window.vfLab = labApi
    return () => {
      window.vfLab = undefined
    }
  }, [])

  return (
    <main id="experiment" className={styles.home} tabIndex={-1}>
      <header className={styles.head}>
        <div>
          <h1>Pick a way to wreck the picture</h1>
          <p>
            Every tile opens a working TV. Drag it, hold it and hit it until the
            picture comes apart.
          </p>
        </div>
        <button
          type="button"
          className={styles.surprise}
          onClick={() => open(TILES[Math.floor(Math.random() * TILES.length)]!)}
        >
          Surprise me
        </button>
      </header>
      <ul className={styles.front} aria-label="Start here">
        {FRONT.map(tile => (
          <li key={tile.id}>
            <TileLink tile={tile} front />
          </li>
        ))}
      </ul>
      <ul className={styles.rest} aria-label="More experiments">
        {REST.map(tile => (
          <li key={tile.id}>
            <TileLink tile={tile} front={false} />
          </li>
        ))}
      </ul>
      <p className={styles.credits}>
        <a href="/credits/">Footage and photo credits</a>
      </p>
    </main>
  )
}
