import { cx } from '../ui/cx'
import styles from './cam.module.css'
import { CloseIcon } from './icons'

import type { On } from './onList'
import type { CSSProperties } from 'react'

// One line of chips for everything that is changing the picture, so a look
// stacked on another tab, a moved knob or a picture on B never goes out of
// sight. A tap on a chip's name goes to where it is set, and its cross takes
// that one thing off.
export function OnRow(props: {
  items: readonly On[]
  onGo: (item: On) => void
  onOff: (item: On) => void
}) {
  return (
    <ul className={styles.onRow} aria-label="On the picture">
      {props.items.map(item => {
        const weight = 'weight' in item ? item.weight : null
        const fill: CSSProperties & Record<'--w', string> = {
          '--w': `${Math.round((weight ?? 1) * 100)}%`,
        }
        return (
          <li
            key={`${item.kind}:${'name' in item ? item.name : item.label}`}
            className={cx(styles.on1, item.kind === 'layer' && styles.on1Mixed)}
            style={fill}
          >
            <button className={styles.on1Name} onClick={() => props.onGo(item)}>
              {item.label}
              {weight === null || weight === 1 ? null : (
                <span className={styles.on1Pct}>
                  {Math.round(weight * 100)}
                </span>
              )}
            </button>
            <button
              className={styles.on1Off}
              aria-label={`take ${item.label} off`}
              onClick={() => props.onOff(item)}
            >
              <CloseIcon />
            </button>
          </li>
        )
      })}
    </ul>
  )
}
