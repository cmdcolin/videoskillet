import { cx } from '../ui/cx'
import { GridIcon, MenuIcon, ShuffleIcon } from '../ui/icons'
import styles from './cam.module.css'
import { LookChip, TileFace } from './LookChip'
import { lookLabel } from './looks'
import { OnRow } from './OnRow'

import type { Layers, Look, Shelf } from './looks'
import type { On } from './onList'
import type { ReactNode } from 'react'

// The strip mounts afresh for each tab and scrolls to the look that is up.
// Stable, so a render leaves the strip where the thumb put it.
const showUpChip = (nav: HTMLElement | null) =>
  nav
    ?.querySelector('[aria-pressed="true"]')
    ?.scrollIntoView({ inline: 'center', block: 'nearest' })

// The tabs for each part of the signal path, the row that randomizes and picks
// names or pictures, and the strip of looks. The faults tab shows its pads,
// passed as children, in place of the last two.
export function LookStrip(props: {
  shelves: readonly Shelf[]
  shelf: Shelf
  faults: boolean
  normal: boolean
  look: Look | null
  layers: Layers
  names: boolean
  onNames: (names: boolean) => void
  onShelf: (name: string) => void
  onFaults: () => void
  onRoll: () => void
  onNormal: () => void
  onPick: (name: string) => void
  onWeigh: (name: string, weight: number) => void
  // What is on the picture. Two or more things show as a row of chips under
  // the strip, and a tab holding a look that is in has its name in green.
  on?: {
    items: readonly On[]
    onGo: (item: On) => void
    onOff: (item: On) => void
  }
  children: ReactNode
}) {
  const { look, shelf, faults, names, on } = props
  const holds = (s: Shelf) =>
    s.looks.some(
      n =>
        (look !== null && !look.rolled && look.name === n) ||
        (props.layers[n] ?? 0) > 0,
    )
  // The look's own tile already shows it, so the row waits for a second thing
  // or for one thing that is not the look.
  const showOn =
    on !== undefined &&
    (on.items.length >= 2 || on.items.some(i => i.kind !== 'look'))
  return (
    <>
      <div className={styles.tabs} role="tablist" aria-label="Kinds of preset">
        {props.shelves.map(s => (
          <button
            key={s.name}
            role="tab"
            aria-selected={!faults && s === shelf}
            className={cx(
              styles.tab,
              holds(s) && styles.tabHolds,
              !faults && s === shelf && styles.tabOn,
            )}
            aria-description={holds(s) ? 'has a preset in' : undefined}
            onClick={() => props.onShelf(s.name)}
          >
            {s.name}
          </button>
        ))}
        <button
          role="tab"
          aria-selected={faults}
          className={cx(styles.tab, styles.faultsTab, faults && styles.tabOn)}
          onClick={() => props.onFaults()}
        >
          faults
        </button>
      </div>

      {faults ? (
        props.children
      ) : (
        <>
          <div className={styles.actions}>
            <button
              className={styles.button}
              title="put up a preset picked at random"
              onClick={() => props.onRoll()}
            >
              <ShuffleIcon />
              randomize
            </button>
            <p className={styles.stripTip}>
              <span>
                <span className={styles.byMouse}>click</span>
                <span className={styles.byTouch}>tap</span> to turn a preset on
              </span>{' '}
              <span>
                drag <span className={styles.dragUp}>up or down</span>
                <span className={styles.dragSideways}>sideways</span> to fade it
              </span>
            </p>
            <div
              className={styles.viewSwitch}
              role="radiogroup"
              aria-label="Preset display"
            >
              <button
                role="radio"
                aria-checked={!names}
                aria-label="pictures"
                title="show the presets as pictures"
                onClick={() => props.onNames(false)}
              >
                <GridIcon />
              </button>
              <button
                role="radio"
                aria-checked={names}
                aria-label="names"
                title="show the presets as names only"
                onClick={() => props.onNames(true)}
              >
                <MenuIcon />
              </button>
            </div>
          </div>
          <nav
            key={shelf.name}
            className={cx(styles.strip, names && styles.names)}
            aria-label="Presets"
            ref={showUpChip}
          >
            <button
              className={cx(styles.tile, props.normal && styles.tileOn)}
              data-look="normal"
              aria-label="normal"
              aria-pressed={props.normal}
              onClick={() => props.onNormal()}
            >
              <TileFace name="normal" label="normal" picture={!names} />
            </button>
            {shelf.looks.map(name => {
              const up = look !== null && !look.rolled && look.name === name
              return (
                <LookChip
                  key={name}
                  name={name}
                  label={lookLabel({ name, strength: 1, rolled: false })}
                  up={up}
                  weight={up ? look.strength : (props.layers[name] ?? 0)}
                  picture={!names}
                  onPick={() => props.onPick(name)}
                  onWeigh={w => props.onWeigh(name, w)}
                />
              )
            })}
          </nav>
          {showOn ? (
            <OnRow items={on.items} onGo={on.onGo} onOff={on.onOff} />
          ) : null}
        </>
      )}
    </>
  )
}
