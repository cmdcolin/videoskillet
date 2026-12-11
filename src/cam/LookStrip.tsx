import { cx } from '../ui/cx'
import { GridIcon, MenuIcon } from '../ui/icons'
import styles from './cam.module.css'
import { BulbIcon, ShuffleIcon } from './icons'
import { LookChip, TileFace } from './LookChip'
import { lookLabel } from './looks'

import type { Layers, Look, Shelf } from './looks'
import type { ReactNode } from 'react'

// The strip mounts afresh for each tab and scrolls to the look that is up.
// Stable, so a render leaves the strip where the thumb put it.
const showUpChip = (nav: HTMLElement | null) =>
  nav
    ?.querySelector('[aria-pressed="true"]')
    ?.scrollIntoView({ inline: 'center', block: 'nearest' })

// The tabs for each part of the signal path and the strip of looks under them.
// The faults tab shows its pads, passed as children, in place of the strip.
export function LookStrip(props: {
  shelves: readonly Shelf[]
  shelf: Shelf
  faults: boolean
  normal: boolean
  look: Look | null
  layers: Layers
  tweaked: boolean
  names: boolean
  blendSeen: boolean
  onBlendSeen: () => void
  onNames: (names: boolean) => void
  onShelf: (name: string) => void
  onFaults: () => void
  onRoll: () => void
  onNormal: () => void
  onPick: (name: string) => void
  onWeigh: (name: string, weight: number) => void
  children: ReactNode
}) {
  const { look, shelf, faults, names } = props
  return (
    <>
      <div className={styles.tabRow}>
        <div
          className={styles.tabs}
          role="tablist"
          aria-label="Kinds of preset"
        >
          {props.shelves.map(s => (
            <button
              key={s.name}
              role="tab"
              aria-selected={!faults && s === shelf}
              className={cx(styles.tab, !faults && s === shelf && styles.tabOn)}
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

      {faults ? (
        props.children
      ) : (
        <>
          {props.blendSeen ? null : (
            <button
              className={styles.stripTip}
              title="tap to hide this tip"
              onClick={() => props.onBlendSeen()}
            >
              <BulbIcon />
              <span>
                tap a preset to switch, or drag it{' '}
                <span className={styles.dragUp}>up</span>
                <span className={styles.dragSideways}>sideways</span> to fade it
                in
              </span>
            </button>
          )}
          <nav
            key={shelf.name}
            className={cx(styles.strip, names && styles.names)}
            aria-label="Presets"
            ref={showUpChip}
          >
            <span className={styles.roll}>
              <button
                className={cx(
                  styles.chip,
                  look?.rolled === true && styles.chipOn,
                )}
                title="scramble the picture"
                aria-label="random"
                aria-pressed={look?.rolled === true}
                onClick={() => props.onRoll()}
              >
                <ShuffleIcon />
              </button>
            </span>
            <button
              className={cx(
                styles.tile,
                styles.tilePlain,
                props.normal && styles.tileOn,
              )}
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
                >
                  {up && props.tweaked ? (
                    <span className={styles.chipStrength}>•</span>
                  ) : null}
                </LookChip>
              )
            })}
          </nav>
        </>
      )}
    </>
  )
}
