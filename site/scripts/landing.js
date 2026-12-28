// The gallery cards, on the home page and on /gallery/. One clip plays at a
// time, and nothing is fetched until it is about to be looked at.
//
// Everything degrades to the stills if it does not run.
const motion = matchMedia('(prefers-reduced-motion: reduce)')

// One card plays, and it is the one being looked at: the card under the
// pointer or holding focus, and on a touchscreen the card crossing the
// middle of the screen. Hover and focus start a clip whatever the motion
// preference says, because both of them are something the reader did.
const cards = [...document.querySelectorAll('.demo')]
let live

// `preload` is raised off the markup's `none` as well as the source being set,
// and that is the half that does the work: a `src` on a clip the browser has
// been told not to preload leaves it at readyState 0 until something plays it,
// so opening one without this buys nothing at all.
const open = card => {
  const clip = card.querySelector('video')
  if (!clip.src) {
    clip.preload = 'metadata'
    clip.src = clip.dataset.src
  }
}

// A clip that has not started this long after its card is hovered gets the
// loading bar, so a slow download does not look like a dead card.
const LOADING_MS = 300
let loadingTimer

const activate = card => {
  if (live !== card) {
    clearTimeout(loadingTimer)
    if (live) {
      live.classList.remove('live', 'loading')
      live.querySelector('video').pause()
    }
    live = card
    if (card) {
      open(card)
      const clip = card.querySelector('video')
      loadingTimer = setTimeout(() => card.classList.add('loading'), LOADING_MS)
      // The class lands on the promise rather than beside it, so a clip
      // that is still opening never gets faded up over the still it is
      // there to replace.
      clip
        .play()
        .then(() => card.classList.add('live'))
        .catch(() => {})
        .finally(() => {
          if (live === card) {
            clearTimeout(loadingTimer)
          }
          card.classList.remove('loading')
        })
    }
  }
}

// Firefox can restore this page from its back-forward cache after a card is
// clicked. The clicked card's clip comes back paused while `live` still names
// it, and hovering that card again would then do nothing. Clearing `live`
// makes the next hover start the clip.
addEventListener('pageshow', event => {
  if (event.persisted && live) {
    activate(undefined)
  }
})

for (const card of cards) {
  card.addEventListener('pointerenter', () => activate(card))
  card.addEventListener('pointerleave', () => activate(undefined))
  card.addEventListener('focus', () => activate(card))
  card.addEventListener('blur', () => activate(undefined))
}

// What made hovering a card look like it had done nothing is the decode, not
// the fetch. A clip opened at the moment the pointer lands on it is 233-488ms
// from a first frame in Chrome, and 150-700ms in Firefox with the file already
// in cache — up to 1.9s on a cold one. That is long enough that the reader has
// moved the mouse again by then and reads *that* as what started it. So a card
// opens its clip when it reaches the screen, and the hover has only play() left
// to do: 1ms.
//
// The whole gallery costs 279K on Chrome, which stops once it has frames. On
// Firefox, which takes the whole of every clip it is shown, a screenful is
// 1.8M. It is still the rule the page has always kept — a card on screen is a
// card about to be looked at — and it is asked of a pointer that can hover, so
// a phone fetches one clip at a time as it scrolls past, as before. The margin
// makes it a look-ahead rather than an arrival: a card is open before it
// reaches the screen, because scrolling down and hovering the card that has
// just come up is the ordinary way to read a gallery.
//
// It waits for the window to load, so the clips do not compete with the pictures
// already on screen.
//
// Not for a reader who asked for reduced motion, who gets the clip on hover
// the way they always did — hover is something they *did*, and it still plays
// — but is not handed 2.2M of the gallery in advance on the chance of it.
if (!motion.matches && matchMedia('(hover: hover)').matches) {
  const lookAhead = () => {
    const showing = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            open(entry.target)
          }
        }
      },
      { rootMargin: '800px 0px' },
    )
    for (const card of cards) {
      showing.observe(card)
    }
  }
  const settled = () => {
    if (window.requestIdleCallback === undefined) {
      lookAhead()
    } else {
      requestIdleCallback(() => lookAhead())
    }
  }
  if (document.readyState === 'complete') {
    settled()
  } else {
    addEventListener('load', () => settled())
  }
}

if (!motion.matches && matchMedia('(hover: none)').matches) {
  const band = new Set()
  const crossing = new IntersectionObserver(
    entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          band.add(entry.target)
        } else {
          band.delete(entry.target)
        }
      }
      activate([...band][0])
    },
    { rootMargin: '-40%' },
  )
  for (const card of cards) {
    crossing.observe(card)
  }
}
