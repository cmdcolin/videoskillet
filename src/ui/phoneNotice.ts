import {
  desktopSiteSwitch,
  isPhone,
  layoutShrink,
  showsDesktopSite,
} from './phone'
import './phoneNotice.css'

interface Note {
  key: string
  says: string
  go?: { label: string; href: () => string }
}

const closed = new Set<string>()

const seen = (key: string) => {
  try {
    return closed.has(key) || localStorage.getItem(key) !== null
  } catch {
    return closed.has(key)
  }
}

const markSeen = (key: string) => {
  closed.add(key)
  try {
    localStorage.setItem(key, '1')
  } catch {
    // Without storage the note stays closed until the page reloads.
  }
}

const desktopSite = (): Note => ({
  key: 'videoskillet_desktopSiteNote',
  says: `This phone is showing the desktop version of the site, so everything is drawn small. ${desktopSiteSwitch()}`,
})

const camera = (href: () => string): Note => ({
  key: 'videoskillet_cameraNote',
  says: 'The camera page is made for touch screens.',
  go: { label: 'Open this look in the camera →', href },
})

// A visitor who came from another page of this site chose the full app there.
const cameFromHere = () => {
  try {
    return new URL(document.referrer).origin === location.origin
  } catch {
    return false
  }
}

function fill(bar: HTMLElement, note: Note, close: () => void) {
  const says = document.createElement('p')
  says.className = 'phoneNoteSays'
  says.textContent = note.says
  bar.append(says)
  if (note.go !== undefined) {
    const go = document.createElement('a')
    go.className = 'phoneNoteGo'
    go.textContent = note.go.label
    const { href } = note.go
    go.href = href()
    go.addEventListener('click', () => {
      go.href = href()
    })
    bar.append(go)
  }
  const button = document.createElement('button')
  button.className = 'phoneNoteClose'
  button.textContent = '✕'
  button.setAttribute('aria-label', 'Close')
  button.addEventListener('click', () => {
    markSeen(note.key)
    close()
  })
  bar.append(button)
}

// A bar across the top of the page that tells a phone showing the desktop site
// how to turn it off, and, where `cameraHref` is given, offers a phone on the
// full app the same look in the camera. Closing a note keeps it closed on later
// visits.
export function showPhoneNotes(cameraHref?: () => string) {
  const bar = document.createElement('div')
  bar.className = 'phoneNote'
  bar.setAttribute('role', 'status')
  bar.hidden = true
  document.body.append(bar)
  let shown: string | undefined

  const update = () => {
    const note = [
      showsDesktopSite() ? desktopSite() : undefined,
      cameraHref !== undefined && isPhone() && !cameFromHere()
        ? camera(cameraHref)
        : undefined,
    ].find(n => n !== undefined && !seen(n.key))
    if (note?.key !== shown) {
      shown = note?.key
      bar.replaceChildren()
      bar.hidden = note === undefined
      if (note !== undefined) fill(bar, note, update)
    }
    bar.style.zoom = String(Math.max(layoutShrink(), 1))
  }

  update()
  addEventListener('resize', update)
}
