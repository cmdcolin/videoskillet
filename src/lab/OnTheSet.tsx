import { MenuItem, Popover } from '../ui/LabDiagram'
import styles from './lab.module.css'

import type { ReactNode } from 'react'

export interface SetChoice {
  label: string
  chosen: boolean
  pick: () => void
}

export interface SetBand {
  head: string | null
  choices: readonly SetChoice[]
}

// One source on the set, as the header names it: a button carrying what is on
// it, which opens a menu of everything that can go there. The source line in
// the app works the same way.
export function SetMenu({
  tag,
  name,
  off,
  disabled,
  bands,
  calling = false,
  align = 'start',
}: {
  tag: string
  name: string
  off: boolean
  disabled: boolean
  bands: readonly SetBand[]
  // Pulses until the reader picks something, on an experiment that needs it.
  calling?: boolean
  align?: 'start' | 'end'
}) {
  return (
    <Popover
      align={align}
      trigger={attrs => (
        <button
          type="button"
          className={[
            styles.setPick,
            off ? styles.setOff : '',
            calling ? styles.setCalling : '',
          ].join(' ')}
          popoverTarget={attrs.popoverTarget}
          style={attrs.style}
          disabled={disabled}
        >
          <b>{tag}</b> <span className={styles.setName}>{name}</span>
          <span className={styles.setCaret} aria-hidden="true">
            ▾
          </span>
        </button>
      )}
    >
      {id => (
        <div className={styles.setList} role="menu" aria-label={tag}>
          {bands
            .filter(band => band.choices.length > 0)
            .map((band, i) => (
              <div key={band.head ?? i} className={styles.setBand}>
                {band.head === null ? null : (
                  <div className={styles.setHead}>{band.head}</div>
                )}
                {band.choices.map(choice => (
                  <MenuItem
                    key={choice.label}
                    icon={choice.chosen ? '✓' : ''}
                    label={choice.label}
                    hint=""
                    closes={id}
                    onClick={choice.pick}
                  />
                ))}
              </div>
            ))}
        </div>
      )}
    </Popover>
  )
}

// What a reader does with a setup once it is made. `said` stands in for the
// name for a moment after a link is copied.
export function KeepMenu({
  said,
  acts,
  children,
}: {
  said: string
  acts: readonly { label: string; act: () => void }[]
  children: ReactNode
}) {
  return (
    <Popover
      align="end"
      trigger={attrs => (
        <button
          type="button"
          className={styles.setPick}
          popoverTarget={attrs.popoverTarget}
          style={attrs.style}
        >
          <span aria-live="polite">{said === '' ? KEEP : said}</span>
          <span className={styles.setCaret} aria-hidden="true">
            ▾
          </span>
        </button>
      )}
    >
      {id => (
        <div className={styles.setList} role="menu" aria-label={KEEP}>
          {/* By place, because a line whose words change on a press is still the
              button that closes the menu. */}
          {acts.map(({ label, act }, i) => (
            <MenuItem
              key={i}
              icon=""
              label={label}
              hint=""
              closes={id}
              onClick={act}
            />
          ))}
          {children}
        </div>
      )}
    </Popover>
  )
}

const KEEP = 'Save or share'

export function OnTheSet({ children }: { children: ReactNode }) {
  return (
    <div className={styles.nowPlaying} role="group" aria-label="On the set">
      {children}
    </div>
  )
}
