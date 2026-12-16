import { Help } from './Help'
import styles from './lab.module.css'

import type { ReactNode } from 'react'

export type Box = readonly [
  left: number,
  top: number,
  right: number,
  bottom: number,
]

export interface Hotspot {
  label: string
  box: Box
  pressed?: boolean
  // A key the reader has not pressed yet rings until the first press.
  touched?: boolean
  onPress: () => void
}

export interface PhotoSize {
  width: number
  height: number
}

const percentBox = ([left, top, right, bottom]: Box, size: PhotoSize) => ({
  left: `${(left / size.width) * 100}%`,
  top: `${(top / size.height) * 100}%`,
  width: `${((right - left) / size.width) * 100}%`,
  height: `${((bottom - top) / size.height) * 100}%`,
})

export function PhotoDevice({
  src,
  size,
  hotspots,
  className,
  help,
  helpLabel,
  children,
}: {
  src: string
  size: PhotoSize
  hotspots: readonly Hotspot[]
  className: string | undefined
  help: string
  helpLabel: string
  children?: ReactNode
}) {
  return (
    <div
      className={`${styles.photoDevice} ${className ?? ''}`}
      style={{ aspectRatio: `${size.width} / ${size.height}` }}
    >
      <img src={src} alt="" draggable={false} decoding="async" />
      <span className={styles.photoHelp}>
        <Help label={helpLabel}>{help}</Help>
      </span>
      {children}
      {hotspots.map(h => (
        <button
          key={h.label}
          type="button"
          className={styles.hot}
          style={percentBox(h.box, size)}
          aria-label={h.label}
          aria-pressed={h.pressed}
          data-touched={h.touched}
          title={h.label}
          onClick={h.onPress}
        />
      ))}
    </div>
  )
}
