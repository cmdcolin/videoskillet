import { useEffect, useState } from 'react'

import { ToggleButtonGroup } from '../ui/LabDiagram'
import { EAR_LIMIT } from './aerial'
import { readParam, writeParam } from './hashParams'
import styles from './lab.module.css'
import { Credit } from './stories/photoCredits'

import type { Ears } from './aerial'
import type {
  KeyboardEvent,
  PointerEvent,
  ReactNode,
  SyntheticEvent,
} from 'react'

const ROD = 94
const BASE = { x: 100, y: 96 }
const KEY_STEP = 0.04
const KEY_TURNS: Readonly<Record<string, number>> = {
  ArrowLeft: -KEY_STEP,
  ArrowDown: -KEY_STEP,
  ArrowRight: KEY_STEP,
  ArrowUp: KEY_STEP,
  PageDown: -KEY_STEP * 5,
  PageUp: KEY_STEP * 5,
}

const limit = (angle: number) =>
  Math.min(EAR_LIMIT, Math.max(-EAR_LIMIT, angle))

const degrees = (angle: number) => Math.round((angle * 180) / Math.PI)

const tip = (angle: number) => ({
  x: BASE.x + ROD * Math.sin(angle),
  y: BASE.y - ROD * Math.cos(angle),
})

// A chevron on either side of a rod's tip, pointing the way it turns, as the
// plot handles draw their axis.
const turnArrow = (angle: number, side: 1 | -1) => {
  const end = tip(angle)
  const t = { x: Math.cos(angle) * side, y: Math.sin(angle) * side }
  const n = { x: -t.y, y: t.x }
  const p = { x: end.x + t.x * 12, y: end.y + t.y * 12 }
  const wing = (k: number) =>
    `${(p.x - t.x * 3 + n.x * 3 * k).toFixed(1)} ${(p.y - t.y * 3 + n.y * 3 * k).toFixed(1)}`
  return `M${wing(1)}L${p.x.toFixed(1)} ${p.y.toFixed(1)}L${wing(-1)}`
}

const angleAt = (e: PointerEvent<SVGSVGElement>) => {
  const r = e.currentTarget.getBoundingClientRect()
  const x = ((e.clientX - r.left) / r.width) * 200
  const y = ((e.clientY - r.top) / r.height) * 100
  return limit(Math.atan2(x - BASE.x, BASE.y - y))
}

interface RodProps {
  name: string
  angle: number
  onTurn: (angle: number) => void
}

function Rod({ name, angle, onTurn }: RodProps) {
  const end = tip(angle)
  const onKeyDown = (e: KeyboardEvent<SVGGElement>) => {
    const step = KEY_TURNS[e.key]
    if (step !== undefined) {
      e.preventDefault()
      e.stopPropagation()
      onTurn(limit(angle + step))
    }
  }
  return (
    <g
      className={styles.rod}
      tabIndex={0}
      role="slider"
      aria-label={`${name} rod`}
      aria-orientation="horizontal"
      aria-valuemin={degrees(-EAR_LIMIT)}
      aria-valuemax={degrees(EAR_LIMIT)}
      aria-valuenow={degrees(angle)}
      aria-valuetext={`${degrees(angle)} degrees`}
      onKeyDown={onKeyDown}
    >
      <line x1={BASE.x} y1={BASE.y} x2={end.x} y2={end.y} />
      <circle className={styles.earHalo} cx={end.x} cy={end.y} r={7.5} />
      <path
        className={styles.earArrow}
        d={turnArrow(angle, 1) + turnArrow(angle, -1)}
      />
      <circle className={styles.earKnob} cx={end.x} cy={end.y} r={3.6} />
    </g>
  )
}

function Antenna({
  ears,
  onEars,
}: {
  ears: Ears
  onEars: (ears: Ears) => void
}) {
  const [held, setHeld] = useState<keyof Ears | null>(null)

  const turn = (rod: keyof Ears, angle: number) =>
    onEars({ ...ears, [rod]: angle })

  return (
    <svg
      className={styles.ears}
      viewBox="0 0 200 100"
      role="group"
      aria-label="Rabbit-ear antenna"
      onPointerDown={e => {
        const a = angleAt(e)
        const rod =
          Math.abs(a - ears.left) < Math.abs(a - ears.right) ? 'left' : 'right'
        e.currentTarget.setPointerCapture(e.pointerId)
        setHeld(rod)
        turn(rod, a)
      }}
      onPointerMove={e => {
        if (held !== null) turn(held, angleAt(e))
      }}
      onPointerUp={() => setHeld(null)}
      onPointerCancel={() => setHeld(null)}
    >
      <Rod name="Left" angle={ears.left} onTurn={a => turn('left', a)} />
      <Rod name="Right" angle={ears.right} onTurn={a => turn('right', a)} />
      <path
        className={styles.earsBase}
        d="M78 100 Q78 85 100 85 Q122 85 122 100 Z"
      />
    </svg>
  )
}

interface TvSetProps {
  // Shows the picture with no cabinet, whichever one the reader chose.
  bare: boolean
  antenna?: { ears: Ears; onEars: (ears: Ears) => void }
  power?: { on: boolean; onPower: () => void }
  onPerch: (perch: HTMLElement | null) => void
  appHref: () => string | null
  children: ReactNode
}

const SET_KEY = 'lab-set'

const CREDITS = {
  plain: {
    author: 'SarniaMD2002',
    page: 'https://commons.wikimedia.org/wiki/File:Orion_TV1326C.jpg',
    licence: 'CC0',
    licenceUrl: undefined,
  },
  walnut: {
    author: 'Tomislav Medak',
    page: 'https://commons.wikimedia.org/wiki/File:Old_TV_set_(3804053850).jpg',
    licence: 'CC BY 2.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/2.0',
  },
} as const

type SetName = keyof typeof CREDITS | 'none'

const SETS = [
  { name: 'plain', label: 'Plain' },
  { name: 'walnut', label: 'Walnut' },
  { name: 'none', label: 'None' },
] as const

const startingSet = (): SetName => {
  const saved = readParam('set') ?? localStorage.getItem(SET_KEY)
  return saved === 'walnut' || saved === 'none' ? saved : 'plain'
}

export function TvSet({
  bare,
  antenna,
  power,
  onPerch,
  appHref,
  children,
}: TvSetProps) {
  const [chosen, setSet] = useState(startingSet)
  const set = bare ? 'none' : chosen
  const credit = set === 'none' ? null : CREDITS[set]
  useEffect(() => {
    const onHash = () => setSet(startingSet())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const follow = (e: SyntheticEvent<HTMLAnchorElement>) => {
    const href = appHref()
    if (href !== null) e.currentTarget.href = href
  }
  const choose = (next: SetName) => {
    localStorage.setItem(SET_KEY, next)
    writeParam('set', next)
    setSet(next)
  }
  return (
    <div className={styles.set} data-set={set}>
      {antenna === undefined ? null : <Antenna {...antenna} />}
      <div className={styles.tv}>
        <div className={styles.tube}>{children}</div>
        <span className={styles.shell} />
        <span className={styles.glint} />
        <div ref={onPerch} className={styles.perch} />
        {power === undefined || set === 'none' ? null : (
          <button
            type="button"
            className={styles.setPower}
            aria-label="Power"
            aria-pressed={power.on}
            onClick={power.onPower}
          />
        )}
      </div>
      <div className={styles.credit}>
        <div className={styles.pictureRow}>
          <a
            className={styles.toApp}
            href="../app/"
            target="_blank"
            rel="noreferrer"
            onPointerDown={follow}
            onFocus={follow}
            onContextMenu={follow}
            onClick={follow}
          >
            Open this in the app →
          </a>
        </div>
        <div className={styles.setLine}>
          <span aria-hidden="true">TV</span>
          <ToggleButtonGroup
            label="TV"
            options={SETS.map(o => o.label)}
            value={SETS.findIndex(o => o.name === set)}
            small
            onChange={i => choose(SETS[i]!.name)}
          />
        </div>
        {credit === null ? null : (
          <Credit>
            TV photo: <a href={credit.page}>{credit.author}</a>,{' '}
            {credit.licenceUrl === undefined ? (
              credit.licence
            ) : (
              <a href={credit.licenceUrl}>{credit.licence}</a>
            )}
          </Credit>
        )}
      </div>
    </div>
  )
}
