import { useRef } from 'react'

import { clamp01 } from '../core/math'
import { publicUrl } from '../publicUrl'
import { cx } from '../ui/cx'
import styles from './cam.module.css'

import type { CSSProperties } from 'react'

// How far a finger travels before a press is a drag, and how far a drag runs
// the weight from nothing to all of it.
const SLOP = 6
const FULL = 90

export function TileFace(props: {
  name: string
  label: string
  picture: boolean
  // How much of the look is in, once it is partly in.
  part?: string
}) {
  return (
    <>
      {props.picture ? (
        <span className={styles.tilePic}>
          <img
            src={publicUrl(`camthumbs/${props.name}.webp`)}
            alt=""
            draggable={false}
            onError={e => {
              e.currentTarget.hidden = true
            }}
          />
          {props.part === undefined ? null : (
            <span className={styles.tilePart}>{props.part}</span>
          )}
        </span>
      ) : null}
      <span className={styles.tileName}>{props.label}</span>
    </>
  )
}

// A chip on the strip. A tap puts its look up; a drag along the axis the strip
// does not scroll mixes it in partway. A name fills with green as far as it is
// in, and a picture says the percentage.
export function LookChip(props: {
  name: string
  label: string
  up: boolean
  weight: number
  picture: boolean
  onPick: () => void
  onWeigh: (weight: number) => void
}) {
  // Gesture bookkeeping only. `last` is null until the press has gone far
  // enough along the weighing axis to be a drag; a press that goes the other
  // way first is the strip's to scroll. The axis is up and down, and sideways
  // where the strip scrolls up and down.
  const drag = useRef<{
    id: number
    x: number
    y: number
    w: number
    last: number | null
    sideways: boolean
  } | null>(null)
  const dragged = useRef(false)
  const pct = `${Math.round(props.weight * 100)}%`
  const partly = props.weight > 0 && props.weight < 1
  const fill: CSSProperties & Record<'--w', string> = { '--w': pct }
  return (
    <button
      data-look={props.name}
      style={fill}
      className={cx(
        styles.tile,
        (props.up || props.weight > 0) && styles.tileOn,
        props.weight < 1 && styles.tilePartly,
      )}
      aria-pressed={props.up}
      aria-description={
        props.up || props.weight === 0 ? undefined : `${pct} mixed in`
      }
      title="tap to switch to this, drag to fade part of it in"
      onPointerDown={e => {
        drag.current = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          w: props.weight,
          last: null,
          sideways: getComputedStyle(e.currentTarget).touchAction === 'pan-y',
        }
        dragged.current = false
      }}
      onPointerMove={e => {
        const d = drag.current
        if (d !== null && d.id === e.pointerId) {
          const along = d.sideways ? e.clientX : -e.clientY
          if (d.last !== null) {
            d.w = clamp01(d.w + (along - d.last) / FULL)
            d.last = along
            props.onWeigh(d.w)
          } else {
            const dx = Math.abs(e.clientX - d.x)
            const dy = Math.abs(e.clientY - d.y)
            const [travel, across] = d.sideways ? [dx, dy] : [dy, dx]
            if (travel > SLOP && travel > across) {
              d.last = along
              dragged.current = true
              e.currentTarget.setPointerCapture(e.pointerId)
            }
          }
        }
      }}
      onPointerUp={() => {
        drag.current = null
      }}
      onPointerCancel={() => {
        drag.current = null
      }}
      onClick={() => {
        if (dragged.current) dragged.current = false
        else props.onPick()
      }}
    >
      <TileFace
        name={props.name}
        label={props.label}
        picture={props.picture}
        part={partly ? pct : undefined}
      />
    </button>
  )
}
