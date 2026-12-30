import { useId } from 'react'

import { cx } from './cx'
import styles from './Popover.module.css'

import type { CSSProperties, MouseEvent, ReactNode } from 'react'

// One row of a popover menu. The icon sits in a fixed slot so glyphs and svgs
// share a text column; a blank hint means the action has no shortcut. `closes`
// is the menu's id: picking a row runs its action and dismisses the menu, and
// the browser does the dismissing, so there is no close callback to thread.
// Omitted, the row leaves the menu up — for a row that is stepped rather than
// picked, and wants the picture changing under a menu that stays put.
//
// It lives here rather than beside either menu that builds one: the styles it
// wears are this module's, and a second menu copying the markup to reach them
// is exactly how the two drift apart.
export function MenuItem(props: {
  icon: ReactNode
  label: string
  hint: string
  closes?: string
  // What the row does, for a menu whose labels are two words and whose rows do
  // something to the whole board. A hint is a shortcut and has a column of its
  // own; this is the sentence that will not fit in it.
  title?: string
  onClick: (e: MouseEvent) => void
}) {
  return (
    <button
      className={styles.menuItem}
      title={props.title}
      popoverTarget={props.closes}
      popoverTargetAction={props.closes === undefined ? undefined : 'hide'}
      onClick={e => props.onClick(e)}
    >
      <span className={styles.menuLabel}>
        <span className={styles.menuIcon}>{props.icon}</span>
        {props.label}
      </span>
      {props.hint === '' ? null : (
        <span className={styles.menuHint}>{props.hint}</span>
      )}
    </button>
  )
}

// The gap a menu keeps from the edges of the window, and the least of a long one
// worth opening below its trigger.
const EDGE = 8
const LEAST = 240

// Caps a menu to the window below its trigger, and it scrolls from there. Where
// that would leave a sliver, the menu moves up over its trigger instead. CSS has
// no unit for the room under an anchor that every engine here reads.
//
// It pulls a menu back inside the side edges for the same reason. A menu is as
// wide as its content and is placed from its trigger, so content wider than the
// room beside that trigger hangs off the window: the change list is a fixed
// 304px and overhung a 1100px window by 4px, and the saved presets menu, which
// grows leftward from a trigger near the right, started 56px off the left edge
// of a 390px phone. `max-width` cannot answer either, because the overhang is a
// function of where the trigger sits rather than of the window alone.
function fitWindow(menu: HTMLElement) {
  const win = menu.ownerDocument.defaultView
  if (win === null) return
  menu.style.maxHeight = ''
  menu.style.marginTop = ''
  menu.style.marginLeft = ''
  const { top, left, right, height } = menu.getBoundingClientRect()
  // Off the right edge first, then never past the left: a menu wide enough to
  // reach both has to pick one, and the left is where its rows begin.
  let shift = 0
  const over = right - (win.innerWidth - EDGE)
  if (over > 0) shift -= over
  if (left + shift < EDGE) shift = EDGE - left
  if (shift !== 0) {
    const margin = parseFloat(win.getComputedStyle(menu).marginLeft)
    menu.style.marginLeft = `${margin + shift}px`
  }
  const below = win.innerHeight - top - EDGE
  if (height <= below) return
  const cap = Math.max(below, Math.min(height, LEAST))
  menu.style.maxHeight = `${cap}px`
  if (cap > below) {
    const margin = parseFloat(win.getComputedStyle(menu).marginTop)
    menu.style.marginTop = `${margin - (cap - below)}px`
  }
}

// The browser hands focus back only from the outermost menu, so a list opened
// from a row of another dropped it on the page. Focus that has gone somewhere of
// its own, such as a dialog the row opened, stays there.
function giveFocusBack(menu: HTMLElement) {
  const doc = menu.ownerDocument
  const at = doc.activeElement
  if (at !== null && at !== doc.body && !menu.contains(at)) return
  for (const button of doc.querySelectorAll<HTMLElement>('[popovertarget]'))
    if (
      button.getAttribute('popovertarget') === menu.id &&
      !menu.contains(button)
    ) {
      button.focus({ preventScroll: true })
      return
    }
}

// Click-to-open menu anchored to its trigger, built on the native popover.
//
// There is no open state and no event listener here on purpose. `popover="auto"`
// gets light dismiss (click anywhere outside), Escape, and one-open-at-a-time
// from the browser, so the whole thing is a few attributes and a CSS rule
// rather than a useState, a useRef and a document-level pointerdown listener.
//
// The other half of the reason is the top layer: a popover renders there rather
// than in place, so no ancestor's `overflow` can clip it. This menu opens
// downward inside a stage that is only as tall as the picture, and used to lose
// its last items whenever the picture was short.
//
// The anchor is named per instance rather than left implicit: Firefox 151 does
// not resolve the implicit anchor `popovertarget` is meant to set up, and two
// menus sharing one name would both resolve to whichever trigger came last.
// React's useId is not a valid CSS ident (it wraps its counter in « »), hence
// the strip.
export function Popover(props: {
  // The trigger gets the attributes that open the menu and make it the thing
  // the menu hangs off. Anything inside the menu that should close on click
  // takes the id and pairs it with popoverTargetAction="hide" — clicks that
  // land inside and say nothing, like a drag along the zoom slider, leave it
  // open.
  trigger: (attrs: { popoverTarget: string; style: CSSProperties }) => ReactNode
  children: (id: string) => ReactNode
  // Called when the browser opens or closes the menu. The point of it is the
  // *open* edge: a menu with a text field in it wants the caret in that field,
  // and since nothing here holds open state, this event is the only place that
  // knows the menu just appeared. React's `autoFocus` cannot do it — the field is
  // mounted once, while hidden, and never mounts again.
  onOpen?: () => void
  align?: 'start' | 'end'
  // Another element's anchor name to hang off instead of the trigger. For a menu
  // opened from a row of another: Firefox reads a row's place without the
  // translate its own menu sits at, which put the second one off the screen.
  anchor?: string
}) {
  const id = useId()
  const anchorName = `--pop-${id.replaceAll(/\W/g, '')}`
  const { onOpen } = props
  return (
    <>
      {props.trigger({ popoverTarget: id, style: { anchorName } })}
      <div
        id={id}
        popover="auto"
        className={cx(
          styles.menu,
          props.align === 'start' && styles.start,
          props.anchor !== undefined && styles.over,
        )}
        style={{ positionAnchor: props.anchor ?? anchorName }}
        onToggle={e => {
          // React bubbles this one, so a list inside this menu reports here too.
          if (e.target !== e.currentTarget) return
          if (e.newState === 'open') {
            fitWindow(e.currentTarget)
            onOpen?.()
          } else giveFocusBack(e.currentTarget)
        }}
      >
        {props.children(id)}
      </div>
    </>
  )
}
