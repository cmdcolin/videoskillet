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

export function OnTheSet({ children }: { children: ReactNode }) {
  return (
    <div className={styles.nowPlaying} role="group" aria-label="On the set">
      {children}
    </div>
  )
}
