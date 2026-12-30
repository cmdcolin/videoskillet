import { need } from 'skillet-shared/dom'
import { sinceWords } from 'skillet-shared/relative-time'

// The signed-in home, rendered on top of the landing page at the same URL.
//
// `/` is static HTML and stays that way: the landing markup Astro emits is what
// a stranger gets, and nothing here runs until Firebase has answered. cloud.ts
// loads the SDK on the first call that needs it, so the only page loads that
// fetch anything from Google are the ones that already know this browser signed
// in (`wasSignedIn`) and the ones where somebody pressed the button.
//
// Everything below builds DOM nodes and sets `textContent`. The names, the
// queries and the stills are the reader's own document out of Firestore, and a
// name is a string somebody typed — `innerHTML` anywhere in here would hand
// that string to the parser.
import {
  deleteStill,
  editProfiles,
  fetchHome,
  fetchStill,
  fetchStills,
  sessionStill,
  signIn,
  signOut,
  warmSignIn,
  wasSignedIn,
  watchAuth,
} from '../../src/ui/cloud'
import { cameraLink, isPhone } from '../../src/ui/phone'
import { clearProfileCopy } from '../../src/ui/profileCopy'
import {
  PROFILE_NAME_MAX,
  cleanProfileName,
  removeProfile,
  renameProfile,
} from '../../src/ui/profileModel'
import {
  el,
  fillStills,
  linkFor,
  nameRow,
  resumeLink,
  section,
  sessionCard,
  sessionShot,
  shareLink,
  shotFor,
} from './sessionCards'

import type { CloudUser, HomeDoc, Still } from '../../src/ui/cloud'
import type { SavedProfile } from '../../src/ui/profileModel'
import type { SessionEdits } from './sessionCards'

const landing = need('landing')
const home = need('home')
const galleryHost = need('galleryHost')
const signInBtn = need('signIn') as HTMLButtonElement
const acct = need('acct')
const acctBtn = need('acctBtn') as HTMLButtonElement
const acctMenu = need('acctMenu')
const acctName = need('acctName')
const avatar = need('avatar')
const signOutBtn = need('signOut') as HTMLButtonElement
const whyCard = need('whyCard') as HTMLDialogElement
const whyBtns = [need('why')]
const whySignInBtn = need('whySignIn') as HTMLButtonElement
const whyTrouble = need('whyTrouble')

// The gallery cards are server-rendered once, inside the landing page, and the
// signed-in home borrows the same elements. Copying the markup into the script
// would put every demo's name, still and clip in the bundle a second time.
const galleryParts = [...galleryHost.children]

// PROFILE_SLOTS in profileModel: the number keys recall the first nine, so a
// card past the ninth has no key to name.
const SLOTS = 9

// --- pieces of a card -------------------------------------------------------

function lookCard(
  profile: SavedProfile,
  stills: Map<string, Still> | undefined,
  key: number,
  now: number,
  edits: CardEdits,
): HTMLElement {
  const item = el('li')
  const link = el('a', 'demo')
  link.href = isPhone()
    ? cameraLink(profile.query, profile.name)
    : linkFor(profile.query)
  // A look saved before timestamps existed carries no date to show.
  const says = [
    profile.savedAt === undefined
      ? undefined
      : `saved ${sinceWords(profile.savedAt, now)}`,
    key <= SLOTS ? `key ${key}` : undefined,
  ]
    .filter(part => part !== undefined)
    .join(' · ')
  link.append(
    shotFor({ id: profile.id }, stills),
    nameRow(profile.name),
    el('span', 'says', says),
  )
  item.append(link, cardActions(profile, edits))
  return item
}

// A deleted look's still goes with it. Best effort: a still left behind is a
// document nothing reads.
const deleted = (user: CloudUser, profile: SavedProfile) => {
  if (profile.id === undefined) return
  deleteStill(user.uid, profile.id).catch((e: unknown) => {
    console.error('deleting the still failed', e)
  })
}

// CROSS_REPO_SYNC(home-card-actions)
// What a card's verbs need: who is signed in, and how to draw the home again
// from the list an edit left on the account.
interface CardEdits {
  user: CloudUser
  redraw: (profiles: SavedProfile[]) => void
}

// Copy link, rename and delete, in a row under a saved card. The row sits
// beside the card's link, since a button inside an <a> follows the link. A
// rename or a delete runs through the same transaction the app saves with, and
// the home redraws from the list that landed.
function cardActions(profile: SavedProfile, edits: CardEdits): HTMLElement {
  const row = el('div', 'cardActions')
  const status = el('span', 'cardStatus')
  status.setAttribute('role', 'status')

  const act = (label: string, run: () => void) => {
    const button = el('button', 'cardAct', label)
    button.type = 'button'
    button.addEventListener('click', run)
    return button
  }
  const show = (...nodes: HTMLElement[]) => {
    row.replaceChildren(...nodes, status)
  }
  const busy = () => {
    for (const node of row.querySelectorAll<
      HTMLButtonElement | HTMLInputElement
    >('button, input'))
      node.disabled = true
  }

  const idle = (focus?: string) => {
    const buttons = [
      act('Copy link', copy),
      act('Rename', () => {
        rename(profile.name)
      }),
      act('Delete', askDelete),
    ]
    show(...buttons)
    buttons.find(button => button.textContent === focus)?.focus()
  }

  function copy() {
    const link = shareLink(profile.query)
    // An insecure origin has no clipboard at all, and reading it throws before
    // there is a promise to reject.
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(link))
      .then(
        () => {
          status.textContent = 'Link copied'
        },
        () => {
          status.textContent = 'Could not copy the link'
        },
      )
  }

  function rename(start: string) {
    const input = el('input', 'cardRename')
    input.value = start
    input.maxLength = PROFILE_NAME_MAX
    input.setAttribute('aria-label', `New name for ${profile.name}`)
    const save = () => {
      const to = cleanProfileName(input.value)
      if (to === '' || to === profile.name) {
        idle('Rename')
        return
      }
      busy()
      editProfiles(edits.user.uid, list =>
        renameProfile(list, profile.name, to),
      ).then(
        next => {
          if (next.some(p => p.name === profile.name)) {
            rename(to)
            status.textContent = `Another one is already called “${to}”`
          } else edits.redraw(next)
        },
        () => {
          rename(to)
          status.textContent = 'Could not rename. Try again.'
        },
      )
    }
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter') save()
      if (event.key === 'Escape') idle('Rename')
    })
    status.textContent = ''
    show(
      input,
      act('Save', save),
      act('Cancel', () => idle('Rename')),
    )
    input.select()
  }

  function askDelete() {
    status.textContent = ''
    const keep = act('Keep', () => idle('Delete'))
    show(
      el('span', 'cardAsk', `Delete “${profile.name}”?`),
      act('Delete', remove),
      keep,
    )
    keep.focus()
  }

  function remove() {
    busy()
    editProfiles(edits.user.uid, list =>
      removeProfile(list, profile.name),
    ).then(
      next => {
        deleted(edits.user, profile)
        edits.redraw(next)
      },
      () => {
        idle('Delete')
        status.textContent = 'Could not delete. Try again.'
      },
    )
  }

  idle()
  return row
}
// CROSS_REPO_SYNC_END(home-card-actions)

// --- the sections -----------------------------------------------------------

function resumeSection(
  doc: HomeDoc,
  stills: Map<string, Still> | undefined,
  now: number,
) {
  const current = doc.recent[0]
  if (current === undefined) return undefined

  const box = section('resume', 'Continue where you left off')
  const card = el('div', 'resumeCard')
  card.append(sessionShot(doc, current, stills))

  const body = el('div', 'resumeBody')
  body.append(
    el('p', 'when', sinceWords(current.at, now)),
    el(
      'p',
      'resumeSays',
      'Resuming restores the patch, the motion and the cue points, and reloads any video or image that came from a link. A local file, a camera or a screen share has to be picked again.',
    ),
  )
  const row = el('p', 'resumeCta')
  const go = resumeLink(current, 'btn primary')
  const phone = isPhone()
  go.textContent = phone ? 'Resume in the app →' : 'Resume →'
  const fresh = el('a', 'btn')
  fresh.href = phone ? '/cam/' : '/app/'
  fresh.textContent = phone ? 'Start in the camera' : 'Start fresh'
  row.append(go, fresh)
  body.append(row)

  card.append(body)
  box.append(card)
  return box
}

// How many earlier sessions the home page shows. A link to the dedicated page
// for the full list follows them. The account can keep far more than fit here —
// RECENT_MAX in profileModel.ts — without the home page turning into a scroll
// of them.
const EARLIER_PREVIEW = 12

function earlierSection(
  doc: HomeDoc,
  stills: Map<string, Still> | undefined,
  now: number,
  edits: SessionEdits,
) {
  const earlier = doc.recent.slice(1)
  if (earlier.length === 0) return undefined
  const box = section(
    'recent',
    'Earlier sessions',
    'The app saves each visit as you work. Opening one carries on from where that visit stopped.',
  )
  const grid = el('ul', 'grid looks')
  for (const session of earlier.slice(0, EARLIER_PREVIEW))
    grid.append(sessionCard(doc, session, stills, now, edits))
  box.append(grid)
  const more = el('p', 'sessionsMore')
  const go = el('a', 'btn', 'See all sessions →')
  go.href = '/sessions/'
  more.append(go)
  box.append(more)
  return box
}

function emptyLooks(): HTMLElement {
  const box = el('div', 'empty')
  box.append(
    el('h3', 'emptyHead', 'Nothing saved yet'),
    el(
      'p',
      'emptySays',
      'Open the app, dial something in and press ctrl+S. It lands here under the name you give it, on every machine you sign in on.',
    ),
  )
  const go = el('a', 'btn primary')
  go.href = '/app/'
  go.textContent = 'Open the app →'
  box.append(go)
  return box
}

function looksSection(
  doc: HomeDoc,
  stills: Map<string, Still> | undefined,
  now: number,
  edits: CardEdits,
) {
  const box = section('saved', 'Your saved presets')
  if (doc.profiles.length === 0) {
    box.append(emptyLooks())
    return box
  }

  // The key a profile answers to is its position in the stored list, which is
  // insertion order — so the key is read before the sort, and the newest save
  // comes first on the page without moving anybody's key.
  const keyed = doc.profiles.map((profile, i) => ({ profile, key: i + 1 }))
  keyed.sort((a, b) => (b.profile.savedAt ?? 0) - (a.profile.savedAt ?? 0))

  const grid = el('ul', 'grid looks')
  for (const { profile, key } of keyed)
    grid.append(lookCard(profile, stills, key, now, edits))
  box.append(grid)
  return box
}

function failedSection(retry: () => void): HTMLElement {
  const box = section('saved', 'Your saved presets')
  const empty = el('div', 'empty')
  empty.append(
    el('h3', 'emptyHead', 'Your saved presets did not load'),
    el(
      'p',
      'emptySays',
      'The account is signed in, but the request for its saved presets failed. Check the connection and try again.',
    ),
  )
  const again = el('button', 'btn primary', 'Try again')
  again.type = 'button'
  again.addEventListener('click', retry)
  empty.append(again)
  box.append(empty)
  return box
}

function gallerySection(): HTMLElement {
  const box = section(
    'gallery',
    'From the gallery',
    'Open one to load its source and settings.',
  )
  box.append(...galleryParts)
  return box
}

// --- the account end of the bar ---------------------------------------------

// CROSS_REPO_SYNC(home-account)
function paintAvatar(user: CloudUser) {
  avatar.textContent = ''
  avatar.classList.remove('initial')
  const name = user.name ?? ''
  const initial = () => {
    avatar.textContent = (name.trim()[0] ?? '?').toUpperCase()
    avatar.classList.add('initial')
  }
  if (user.photo === null) initial()
  else {
    const img = el('img')
    img.src = user.photo
    img.alt = ''
    img.width = 28
    img.height = 28
    // Google serves an avatar only to a request that names no referrer.
    img.referrerPolicy = 'no-referrer'
    img.addEventListener('error', initial)
    avatar.append(img)
  }
  acctName.textContent = name === '' ? 'Signed in' : name
  acctBtn.setAttribute('aria-label', name === '' ? 'Account' : name)
}

const closeMenu = () => {
  acctMenu.hidden = true
  acctBtn.setAttribute('aria-expanded', 'false')
}

acctBtn.addEventListener('click', event => {
  event.stopPropagation()
  acctMenu.hidden = !acctMenu.hidden
  acctBtn.setAttribute('aria-expanded', String(!acctMenu.hidden))
})
document.addEventListener('click', closeMenu)
// A disclosure, so Escape hands focus back to the button that opened it.
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || acctMenu.hidden) return
  closeMenu()
  acctBtn.focus()
})

// --- why sign in ------------------------------------------------------------

// WhySignInCard.astro writes the card into the page at build time. This opens
// it, shuts it, and hands its button to the sign-in the bar's button uses.
for (const button of whyBtns)
  button.addEventListener('click', () => {
    whyCard.showModal()
  })

need('whyClose').addEventListener('click', () => {
  whyCard.close()
})

whyCard.addEventListener('click', event => {
  // A press that landed on the dialog element and on none of its children
  // landed on the backdrop.
  if (event.target === whyCard) whyCard.close()
})
// CROSS_REPO_SYNC_END(home-account)

// --- the two states ---------------------------------------------------------

// The landing page's gallery section gives up its id while the home is up, so
// `#gallery` names the home's section and the page has one element per id.
const landingGallery = galleryHost.closest('section')

// Counts renders, so stills that arrive after a sign-out or a second paint are
// dropped.
let turn = 0

function settle() {
  turn++
  const root = document.documentElement
  if (root.dataset.home !== 'pending') return
  delete root.dataset.home
  // A link to `/#gallery` arrived while the skeleton hid its target, so the
  // browser had nothing to scroll to.
  if (location.hash !== '')
    document.getElementById(location.hash.slice(1))?.scrollIntoView()
}

function showFrame(user: CloudUser, sections: HTMLElement[]) {
  paintAvatar(user)
  whyCard.close()
  signInBtn.hidden = true
  for (const button of whyBtns) button.hidden = true
  acct.hidden = false

  const rail = el('nav', 'rail')
  rail.setAttribute('aria-label', 'Home')
  for (const [href, label, on] of [
    ['/', 'Home', true],
    ['#saved', 'Saved presets', false],
    ['/gallery/', 'Gallery', false],
    ['/guide/', 'User guide', false],
  ] as [string, string, boolean][]) {
    const link = el('a', on ? 'on' : undefined, label)
    link.href = href
    if (on) link.setAttribute('aria-current', 'page')
    rail.append(link)
  }

  const main = el('div', 'homeMain')
  main.append(...sections, gallerySection())

  const inner = el('div', 'homeIn')
  inner.append(rail, main)
  landingGallery?.removeAttribute('id')
  home.textContent = ''
  home.append(inner)
  home.hidden = false
  landing.hidden = true
  settle()
}

// `stills` left out draws the home without them; `fillStills` adds them.
export function showHome(
  user: CloudUser,
  doc: HomeDoc,
  stills?: Map<string, Still>,
  now = Date.now(),
): void {
  const edits: CardEdits = {
    user,
    // An edit that lands after a sign-out has nothing left to draw on.
    redraw: profiles => {
      if (signedIn?.uid === user.uid) void draw(user, { ...doc, profiles })
    },
  }
  const sessionEdits: SessionEdits = {
    uid: user.uid,
    redraw: recent => {
      if (signedIn?.uid === user.uid) void draw(user, { ...doc, recent })
    },
  }
  showFrame(
    user,
    [
      resumeSection(doc, stills, now),
      earlierSection(doc, stills, now, sessionEdits),
      looksSection(doc, stills, now, edits),
    ].filter(box => box !== undefined),
  )
}

export function showLanding(): void {
  closeMenu()
  acct.hidden = true
  signInBtn.hidden = false
  for (const button of whyBtns) button.hidden = false
  // The gallery goes back where Astro rendered it, so the landing page is
  // whole again without a reload.
  galleryHost.append(...galleryParts)
  landingGallery?.setAttribute('id', 'gallery')
  home.textContent = ''
  home.hidden = true
  landing.hidden = false
  settle()
}

// The stills the last paint fetched, for the account they belong to. A return
// from the app by Back paints again, and every still coming down a second time
// was most of a megabyte for the one or two that can have changed.
let stillCache: { uid: string; stills: Map<string, Still> } | undefined

// The stills `doc` needs that `stills` has no copy of as new as the save: a
// profile saved since, and a session written since. The still is written after
// the entry it belongs to, from the same machine's clock.
function staleStills(doc: HomeDoc, stills: Map<string, Still>): string[] {
  const behind = (id: string, at: number) => (stills.get(id)?.at ?? -1) < at
  const ids = doc.profiles.flatMap(p =>
    p.id !== undefined && p.savedAt !== undefined && behind(p.id, p.savedAt)
      ? [p.id]
      : [],
  )
  for (const session of doc.recent)
    if (behind(sessionStill(session.id), session.at))
      ids.push(sessionStill(session.id))
  return ids
}

async function freshen(
  uid: string,
  doc: HomeDoc,
  cached: Map<string, Still>,
): Promise<Map<string, Still>> {
  const stills = new Map(cached)
  await Promise.all(
    staleStills(doc, cached).map(id =>
      fetchStill(uid, id).then(
        still => {
          if (still !== undefined) stills.set(id, still)
        },
        () => undefined,
      ),
    ),
  )
  return stills
}

// A sign-out during the fetch has already shown the landing page, so paint
// draws only for the account still signed in.
async function paint(user: CloudUser) {
  let doc: HomeDoc
  try {
    doc = await fetchHome(user.uid)
  } catch {
    if (signedIn?.uid === user.uid)
      showFrame(user, [failedSection(() => void paint(user))])
    return
  }
  if (signedIn?.uid !== user.uid) return
  await draw(user, doc)
}

async function draw(user: CloudUser, doc: HomeDoc) {
  const cached = stillCache?.uid === user.uid ? stillCache.stills : undefined
  showHome(user, doc, cached)
  const drawn = turn
  const stills =
    cached === undefined
      ? await fetchStills(user.uid).catch(() => undefined)
      : await freshen(user.uid, doc, cached)
  if (drawn !== turn) return
  if (stills !== undefined) stillCache = { uid: user.uid, stills }
  fillStills(home, stills ?? new Map())
}

// CROSS_REPO_SYNC(home-sign-in)
let signedIn: CloudUser | null = null

// Whether the subscription at the bottom is installed. It paints a sign-in by
// itself, and a second paint from the button fetched the whole home twice.
let watching = wasSignedIn()

// What the why card says about a sign-in that did not finish, or undefined for
// a popup the reader closed: they changed their mind, and the page they are
// looking at is already the right one.
function signInTrouble(e: unknown): string | undefined {
  const code = typeof e === 'object' && e !== null && 'code' in e ? e.code : ''
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  )
    return undefined
  if (code === 'auth/popup-blocked')
    return 'The browser blocked the Google sign-in window. Allow pop-ups for this site and try again.'
  return 'Signing in did not finish. Check the connection and try again.'
}

const startSignIn = (button: HTMLButtonElement) => {
  button.disabled = true
  whyTrouble.hidden = true
  signIn()
    .then(user => {
      signedIn = user
      return watching ? undefined : paint(user)
    })
    .catch((e: unknown) => {
      const trouble = signInTrouble(e)
      if (trouble === undefined) return
      console.error('sign-in failed', e)
      whyTrouble.textContent = trouble
      whyTrouble.hidden = false
      if (!whyCard.open) whyCard.showModal()
    })
    .finally(() => {
      button.disabled = false
    })
}

signInBtn.addEventListener('click', () => {
  startSignIn(signInBtn)
})

whySignInBtn.addEventListener('click', () => {
  startSignIn(whySignInBtn)
})

for (const button of [signInBtn, whySignInBtn, ...whyBtns])
  for (const type of ['pointerenter', 'focus'])
    button.addEventListener(type, warmSignIn, { once: true })

signOutBtn.addEventListener('click', () => {
  signedIn = null
  showLanding()
  void signOut()
})

// Back from /app/ restores this page from the back-forward cache as it was, so
// a look saved in the app would be missing until a reload.
addEventListener('pageshow', event => {
  if (event.persisted && signedIn !== null) void paint(signedIn)
})

// The one path that costs a page load anything: a browser that has signed in
// before subscribes on load, which is what fetches the SDK. Everyone else waits
// for the button. A failure here is the SDK failing to load, and a page with no
// SDK can only be the landing page.
if (wasSignedIn())
  watchAuth(user => {
    signedIn = user
    if (user === null) showLanding()
    else void paint(user)
  }).catch(() => {
    watching = false
    showLanding()
  })
// CROSS_REPO_SYNC_END(home-sign-in)

// The copy of the presets the app keeps for a venue with no network goes with
// the session.
signOutBtn.addEventListener('click', clearProfileCopy)
