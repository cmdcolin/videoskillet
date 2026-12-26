import { useEffect, useRef, useState } from 'react'

import { forgetStories } from './hashParams'
import styles from './home.module.css'
import { labApi } from './labApi'
import { singleHash, SINGLES } from './singles'
import { anyStackHash, namesOn, stackHash, STACKS } from './stacks'

import type { Stack } from './stacks'
import type { ComponentPropsWithRef } from 'react'

// Recorded from each tile's own link by scripts/labtiles.mjs.
const stillOf = ({ slug }: Stack) => `/lab/stacks/${slug}.webp`
const clipOf = ({ slug }: Stack) =>
  `https://myloveydove.com/videoskillet/lab-stacks/${slug}.mp4`

const asks = (media: string) => window.matchMedia(media).matches

// A tile opens on the look in its picture, so nothing the reader set up in an
// experiment before it comes along.
const open = (hash: string) => {
  forgetStories()
  window.scrollTo(0, 0)
  location.hash = hash
}

// "Chroma key, ghosts, magnet": every stack keys its dancer.
const recipe = ({ on }: Stack) =>
  ['Chroma key', ...namesOn(on).map(name => name.toLowerCase())].join(', ')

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

function Tile({ stack }: { stack: Stack }) {
  const [coarse] = useState(() => asks('(pointer: coarse)'))
  const [still] = useState(() => asks('(prefers-reduced-motion: reduce)'))
  const { ref, inView } = useInView(coarse)
  const [pointed, setPointed] = useState(false)
  const [moving, setMoving] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  // Pointing at a tile plays it whatever the motion setting says, because the
  // reader did that.
  const plays = pointed || (!still && inView)

  useEffect(() => {
    const el = video.current
    if (el === null || !plays) return undefined
    let live = true
    if (el.src === '') el.src = clipOf(stack)
    el.playbackRate = stack.pace ?? 1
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
  }, [plays, stack])

  return (
    <Opens
      ref={ref}
      hash={stackHash(stack)}
      className={styles.tile}
      data-tile={stack.slug}
      data-moving={moving}
      onPointerEnter={e => setPointed(e.pointerType === 'mouse')}
      onPointerLeave={() => setPointed(false)}
      onFocus={e => setPointed(e.currentTarget.matches(':focus-visible'))}
      onBlur={() => setPointed(false)}
    >
      <span className={styles.screen}>
        <img
          src={stillOf(stack)}
          alt=""
          width="720"
          height="540"
          decoding="async"
        />
        <video ref={video} muted loop playsInline preload="none" aria-hidden />
      </span>
      <span className={styles.name}>{stack.name}</span>
      <span className={styles.line}>{recipe(stack)}</span>
    </Opens>
  )
}

export function LabHome() {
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
        <div>
          <h1>Pick a way to wreck the picture</h1>
          <p>
            Each tile switches on several circuits at once. Open one, then add
            more, pull some out and throw the joysticks about.
          </p>
        </div>
        <button
          type="button"
          className={styles.surprise}
          onClick={() => open(anyStackHash())}
        >
          Surprise me
        </button>
      </header>
      <ul className={styles.tiles} aria-label="Presets">
        {STACKS.map(stack => (
          <li key={stack.slug}>
            <Tile stack={stack} />
          </li>
        ))}
      </ul>
      <p className={styles.more}>
        More presets are in the <a href="/#gallery">gallery</a>. Those open in
        the full app.
      </p>
      <section className={styles.singles}>
        <h2>One circuit at a time</h2>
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
