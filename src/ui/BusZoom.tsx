import own from './ChyronDiagram.module.css'
import styles from './Diagram.module.css'
import { Diagram, Label, Wire } from './DiagramParts'

import type { KeyboardEvent, ReactNode } from 'react'

export interface Hold {
  bit: number
  high: boolean
}

const WIDTH = 340
const LEFT = 30
const RAIL = 12
const TOP = 22
const BOTTOM = 48
const GROUND = 56
const NAMES = 66

function Press({
  label,
  pressed,
  onPress,
  children,
}: {
  label: string
  pressed: boolean
  onPress: () => void
  children: ReactNode
}) {
  return (
    <g
      className={styles.pick}
      role="button"
      tabIndex={0}
      aria-pressed={pressed}
      aria-label={label}
      onClick={onPress}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          if (!e.repeat) onPress()
        }
      }}
    >
      {children}
    </g>
  )
}

// One bus of the character generator drawn wide, one line per column, so a
// finger can take hold of a single line: press it to tie it to the rail, and
// on a data bus press again to tie it to ground. Where neighbouring lines can
// be crossed, the node between them crosses them.
export function BusZoom({
  prefix,
  n,
  hold,
  cross,
  toGround,
  onLine,
  onCross,
}: {
  prefix: string
  n: number
  hold: Hold | null
  cross?: number | null
  toGround: boolean
  onLine: (bit: number) => void
  onCross?: (low: number) => void
}) {
  const pitch = (WIDTH - LEFT) / n
  const at = (bit: number) => LEFT + pitch * (bit + 0.5)
  const crossed = (bit: number) =>
    cross !== undefined &&
    cross !== null &&
    (bit === cross || bit === cross + 1)
  const line = (bit: number) => {
    if (!crossed(bit)) return `M${at(bit)} ${TOP} V${BOTTOM}`
    const other = bit === cross ? bit + 1 : bit - 1
    return `M${at(bit)} ${TOP} V${TOP + 6} L${at(other)} ${BOTTOM - 6} V${BOTTOM}`
  }
  const last = at(n - 1) + pitch / 2
  const name = (bit: number) => `${prefix}${bit}`
  return (
    <Diagram
      width={WIDTH}
      height={NAMES + 4}
      label={`${prefix}0–${prefix}${n - 1} lines`}
    >
      {() => (
        <>
          <Wire d={`M${LEFT} ${RAIL} H${last}`} />
          <Label x={0} y={RAIL + 3}>
            +5 V
          </Label>
          {toGround ? (
            <>
              <Wire d={`M${LEFT} ${GROUND} H${last}`} />
              <Label x={0} y={GROUND + 3}>
                0 V
              </Label>
            </>
          ) : null}
          {Array.from({ length: n }, (_, bit) => {
            const held = hold?.bit === bit ? hold : null
            const x = at(bit)
            return (
              <Press
                key={bit}
                label={
                  held === null
                    ? `hold ${name(bit)}`
                    : `${name(bit)} held ${held.high ? 'high' : 'low'}`
                }
                pressed={held !== null}
                onPress={() => onLine(bit)}
              >
                <rect
                  x={x - pitch / 2 + 1}
                  y={RAIL - 6}
                  width={pitch - 2}
                  height={NAMES - RAIL + 8}
                  rx={3}
                  className={held === null ? own.hit : own.hitOpen}
                />
                <Wire
                  d={line(bit)}
                  look={held !== null || crossed(bit) ? 'on' : 'plain'}
                />
                {held?.high === true ? (
                  <>
                    <path d={`M${x} ${TOP} V${RAIL}`} className={own.rail} />
                    <circle cx={x} cy={RAIL} r={2} className={own.junction} />
                  </>
                ) : null}
                {held?.high === false ? (
                  <>
                    <path
                      d={`M${x} ${BOTTOM} V${GROUND}`}
                      className={own.rail}
                    />
                    <circle cx={x} cy={GROUND} r={2} className={own.junction} />
                  </>
                ) : null}
                <Label x={x} y={NAMES} anchor="middle" on={held !== null}>
                  {name(bit)}
                </Label>
              </Press>
            )
          })}
          {onCross === undefined
            ? null
            : Array.from({ length: n - 1 }, (_, low) => {
                const x = at(low) + pitch / 2
                const on = cross === low
                return (
                  <Press
                    key={`x${low}`}
                    label={`cross ${name(low)} and ${name(low + 1)}`}
                    pressed={on}
                    onPress={() => onCross(low)}
                  >
                    <rect
                      x={x - 5}
                      y={TOP + 6}
                      width={10}
                      height={BOTTOM - TOP - 12}
                      className={own.hit}
                    />
                    <circle
                      cx={x}
                      cy={(TOP + BOTTOM) / 2}
                      r={3.5}
                      className={on ? own.junction : own.node}
                    />
                  </Press>
                )
              })}
        </>
      )}
    </Diagram>
  )
}
