import {
  Fragment,
  use,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { BypassContext, type Bypass } from './bypass'
import { NEEDS, sliderFor, type SliderNeed } from './controls'
import { useControlReading, useControlsApi } from './ControlsContext'
import { ControlSlider } from './ControlSlider'
import {
  boxFold,
  boxHeight,
  LINE_H,
  lit,
  rightOf,
  type BoxPick,
  type BoxSpec,
  type Column,
} from './diagram'
import styles from './Diagram.module.css'
import { withUnit } from './format'

import type { ControlKey } from '../core/controls'

// CROSS_REPO_SYNC(diagram-parts)
// The drawing sets its words in caps; a unit keeps its own case.
const UNIT =
  /((?<![A-Za-z])(?:[kMG]?Hz|[µnm]s|dB|[mk]V|mA)(?![A-Za-z])|(?<=\d ?)[sk](?![A-Za-z]))/

function Cased({ text }: { text: string }) {
  return text.split(UNIT).map((part, i) =>
    i % 2 ? (
      <tspan key={i} className={styles.unit}>
        {part}
      </tspan>
    ) : (
      part
    ),
  )
}

// A group the pointer and keyboard press to pick a box.
export function Pressable({
  name,
  ariaLabel,
  selected,
  onSelect,
  className,
  opacity,
  children,
}: {
  name: string
  ariaLabel?: string
  selected: boolean
  onSelect?: () => void
  className?: string
  opacity?: number
  children: ReactNode
}) {
  return (
    <g
      opacity={opacity}
      className={onSelect ? `${styles.pick} ${className ?? ''}` : className}
      role={onSelect ? 'button' : undefined}
      tabIndex={onSelect ? 0 : undefined}
      aria-pressed={onSelect ? selected : undefined}
      aria-label={onSelect ? (ariaLabel ?? `${name} controls`) : undefined}
      onClick={onSelect}
      onKeyDown={
        onSelect
          ? e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                if (!e.repeat) onSelect()
              }
            }
          : undefined
      }
    >
      {children}
    </g>
  )
}

// A frame round part of a drawing: accent when a knob inside is off stock,
// filled when its rows are open.
export function Plate({
  x,
  y,
  w,
  h,
  touched,
  selected,
  inert,
}: {
  x: number
  y: number
  w: number
  h: number
  touched?: boolean
  selected?: boolean
  inert?: boolean
}) {
  const look = `${touched ? styles.boxOn : styles.box} ${selected ? styles.selected : ''} ${inert ? styles.inert : ''}`
  return <rect x={x} y={y} width={w} height={h} rx={3} className={look} />
}

// How far a pressable box takes presses above and below its frame. A box draws
// about 20px tall, and the margin brings the target to the 24px a finger needs.
const REACH = 3
const REACH_STYLE = { fill: 'transparent', stroke: 'none' }

// A stage drawn as a box with its name: accent when a knob inside is off stock,
// grey when nothing passes through it. The title is the browser's own tooltip.
export function BoxView({
  box,
  selected,
  onSelect,
}: {
  box: BoxSpec
  selected?: boolean
  onSelect?: (id: string) => void
}) {
  const lines = box.name.split('\n')
  const label = lines.join(' ')
  const pick = box.id !== undefined && box.keys?.length && onSelect
  const h = box.h ?? boxHeight(box.name)
  const top = box.y + (h - LINE_H * lines.length) / 2
  return (
    <Pressable
      name={label}
      selected={selected ?? false}
      onSelect={pick ? () => onSelect(box.id!) : undefined}
      opacity={box.off ? 0.55 : 1}
    >
      {box.help && <title>{`${label} — ${box.help}`}</title>}
      <Plate
        x={box.x}
        y={box.y}
        w={box.w}
        h={h}
        touched={box.touched}
        selected={selected}
        inert={!pick}
      />
      {pick ? (
        <rect
          x={box.x}
          y={box.y - REACH}
          width={box.w}
          height={h + 2 * REACH}
          style={REACH_STYLE}
        />
      ) : null}
      {lines.map((line, i) => (
        <text
          key={line + i}
          x={box.x + box.w / 2}
          y={top + LINE_H * (i + 1) - 3}
          textAnchor="middle"
          className={box.touched ? styles.nameOn : styles.name}
        >
          <Cased text={line} />
        </text>
      ))}
    </Pressable>
  )
}

export type WireLook = 'plain' | 'on' | 'dash' | 'alarm'

const WIRE_CLASS: Record<WireLook, string> = {
  plain: styles.wire!,
  on: styles.wireOn!,
  dash: styles.wireDash!,
  alarm: styles.wireAlarm!,
}

const HEAD_CLASS: Record<WireLook, string> = {
  plain: styles.head!,
  on: styles.headOn!,
  dash: styles.head!,
  alarm: styles.headAlarm!,
}

export function Wire({
  d,
  arrow,
  look,
}: {
  d: string
  arrow?: string
  look?: WireLook
}) {
  return (
    <path
      d={d}
      className={WIRE_CLASS[look ?? 'plain']}
      markerEnd={arrow && `url(#${arrow}-${look ?? 'plain'})`}
    />
  )
}

export function Label({
  x,
  y,
  anchor,
  on,
  pick,
  children,
}: {
  x: number
  y: number
  anchor?: 'start' | 'middle' | 'end'
  on?: boolean
  /** Makes the words a button for a box with no frame of its own. */
  pick?: { id: string; selected: boolean; onSelect: (id: string) => void }
  children: string
}) {
  const text = (
    <text
      x={x}
      y={y}
      textAnchor={anchor ?? 'start'}
      className={on ? styles.noteOn : styles.note}
    >
      <Cased text={children} />
    </text>
  )
  if (!pick) return text
  return (
    <Pressable
      name={pick.id}
      selected={pick.selected}
      onSelect={() => pick.onSelect(pick.id)}
      className={pick.selected ? styles.pickedLabel : ''}
    >
      {text}
    </Pressable>
  )
}

// The drawing's frame: an arrowhead in each wire look's colour, and the width
// the drawing scales from.
export function Diagram({
  left,
  width,
  height,
  label,
  children,
}: {
  /** How far the drawing runs left of x = 0. */
  left?: number
  width: number
  height: number
  label: string
  children: (arrow: string) => ReactNode
}) {
  const arrow = useId()
  return (
    <svg
      className={styles.diagram}
      viewBox={`${-(left ?? 0)} 0 ${width} ${height}`}
      role="group"
      aria-label={label}
    >
      <defs>
        {Object.entries(HEAD_CLASS).map(([look, className]) => (
          <marker
            key={look}
            id={`${arrow}-${look}`}
            viewBox="0 0 6 6"
            refX="5"
            refY="3"
            markerWidth="6"
            markerHeight="6"
            orient="auto"
          >
            <path d="M0 0 L6 3 L0 6 z" className={className} />
          </marker>
        ))}
      </defs>
      {children(arrow)}
    </svg>
  )
}

// A part of a drawing that opens the rows of the box `opens`. `name` is what a
// screen reader hears, where the box's own name would not say which part it is.
export function PickPart({
  opens,
  name,
  pick,
  className,
  children,
}: {
  opens: string
  name?: string
  pick: BoxPick
  className?: string
  children: ReactNode
}) {
  return (
    <Pressable
      name={name ?? opens}
      selected={pick.selected === opens}
      onSelect={() => pick.toggle(opens)}
      className={className}
    >
      {children}
    </Pressable>
  )
}

// A wire and its name drawn as one button that opens the box holding the knob
// the wire stands for. `hit` is the wire's path, drawn again as a wide
// transparent stroke so a thin wire is easy to press.
export function Bend({
  name,
  opens,
  pick,
  hit,
  children,
}: {
  name: string
  opens: string
  pick: BoxPick
  hit: string
  children: ReactNode
}) {
  return (
    <PickPart opens={opens} name={name} pick={pick} className={styles.bendPick}>
      <path d={hit} className={styles.wireHit} />
      {children}
    </PickPart>
  )
}
// CROSS_REPO_SYNC_END(diagram-parts)

// A row of stages wired in series from x = `from` to x = `to`. A wire lights
// once any stage before it is live, and turns to alarm once any is in alarm,
// because what a stage did to the signal rides every wire after it.
export function Chain({
  arrow,
  y,
  from,
  to,
  stages,
  input,
  output,
}: {
  arrow: string
  y: number
  from: number
  to: number
  stages: readonly { at: Column; live: boolean; alarm?: boolean }[]
  input?: string
  output?: string
}) {
  const upstream = stages.map((_, i): WireLook => {
    const before = stages.slice(0, i + 1)
    return before.some(s => s.alarm) ? 'alarm' : lit(before.some(s => s.live))
  })
  return (
    <>
      {input && (
        <Label x={from} y={y - 6}>
          {input}
        </Label>
      )}
      <Wire arrow={arrow} d={`M${from} ${y} H${stages[0]!.at.x}`} />
      {stages.slice(1).map((stage, i) => (
        <Wire
          key={i}
          arrow={arrow}
          d={`M${rightOf(stages[i]!.at)} ${y} H${stage.at.x}`}
          look={upstream[i]}
        />
      ))}
      <Wire
        arrow={arrow}
        d={`M${rightOf(stages.at(-1)!.at)} ${y} H${to}`}
        look={upstream.at(-1)}
      />
      {output && (
        <Label x={to} y={y - 6} anchor="end">
          {output}
        </Label>
      )}
    </>
  )
}

// Draws the summing node where two signals add, as a circle with a plus in it.
export function SumNode({
  x,
  y,
  r,
  on,
}: {
  x: number
  y: number
  r: number
  on: boolean
}) {
  const className = on ? styles.sumOn : styles.sum
  return (
    <>
      <circle cx={x} cy={y} r={r} className={className} />
      <path
        d={`M${x - 3} ${y} H${x + 3} M${x} ${y - 3} V${y + 3}`}
        className={className}
      />
    </>
  )
}

export function Boxes({
  boxes,
  pick,
}: {
  boxes: readonly BoxSpec[]
  pick: BoxPick
}) {
  const bypass = use(BypassContext)
  return boxes.map(b =>
    bypass && b.id !== undefined && b.keys?.length ? (
      <StageSwitch key={b.id} box={b} id={b.id} keys={b.keys} by={bypass} />
    ) : bypass ? (
      <StageName key={b.id ?? b.name} box={b} />
    ) : (
      <BoxView
        key={b.id ?? b.name}
        box={b}
        selected={b.id === pick.selected}
        onSelect={pick.toggle}
      />
    ),
  )
}

// A stage a press does nothing to, outside the panel: its name alone in grey,
// so only the stages that switch draw a box.
function StageName({ box }: { box: BoxSpec }) {
  const lines = box.name.split('\n')
  const h = box.h ?? boxHeight(box.name)
  const top = box.y + (h - LINE_H * lines.length) / 2
  return lines.map((line, i) => (
    <text
      key={line + i}
      x={box.x + box.w / 2}
      y={top + LINE_H * (i + 1) - 3}
      textAnchor="middle"
      className={styles.name}
    >
      <Cased text={line} />
    </text>
  ))
}

// A box whose stage the bench can take out of the path: its lamp is lit while
// the stage acts on the picture. A stage at stock has nothing to take out, so
// it draws as its name alone in grey, like every stage the story leaves alone.
function StageSwitch({
  box,
  id,
  keys,
  by,
}: {
  box: BoxSpec
  id: string
  keys: readonly ControlKey[]
  by: Bypass
}) {
  const state = by.state(id, keys)
  const drawn = { ...box, help: '', off: state === 'bypassed' }
  const label = box.name.split('\n').join(' ')
  const flip = () => by.toggle(id, keys)
  return state === 'stock' ? (
    <StageName box={box} />
  ) : (
    <g
      className={`${styles.pick} ${styles.stageSwitch}`}
      role="switch"
      tabIndex={0}
      aria-checked={state === 'faulting'}
      aria-label={label}
      onClick={flip}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          if (!e.repeat) flip()
        }
      }}
    >
      <title>{state === 'faulting' ? `${label}: in` : `${label}: out`}</title>
      <BoxView box={drawn} />
      <rect
        x={box.x}
        y={box.y - 4}
        width={box.w}
        height={(box.h ?? boxHeight(box.name)) + 8}
        style={REACH_STYLE}
      />
      <circle
        cx={box.x + box.w - 5}
        cy={box.y}
        r={3.2}
        className={state === 'faulting' ? styles.lampOn : styles.lampOff}
      />
    </g>
  )
}

const NEED_OF = new Map<string, SliderNeed | undefined>(Object.entries(NEEDS))

// The rows of the box that is open: the same rows the panel draws anywhere
// else, so a drag, a reset and a mod wire all work from here. Rows behind a shut
// gate the box holds fold into one line under the gate's own row. Rows behind a
// gate held elsewhere stay drawn, under one line that opens it, so pressing a
// box always shows its rows. Pressing a box scrolls its first rows into view,
// because the drawing puts them below its plots. A box open from the first
// render leaves the panel where it is.
export function BoxRows({
  keys,
  note,
  help,
}: {
  keys: readonly ControlKey[] | undefined
  note?: string
  /** What the open box does: two lines, and a press shows the rest. */
  help?: string
}) {
  const fold = useControlReading(c => boxFold(keys ?? [], c)).split(',')
  const top = useRef<HTMLSpanElement>(null)
  const bench = use(BypassContext) !== null
  const opened = keys?.join()
  const was = useRef(opened)
  useEffect(() => {
    if (opened === was.current) return
    was.current = opened
    top.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [opened])
  if (!keys || bench) return null
  const shown = keys.filter(
    (_, i) => fold[i] === '' || fold[i]!.startsWith('>'),
  )
  const folds = new Map<SliderNeed, number>()
  const gates = new Map<SliderNeed, number>()
  for (const token of fold) {
    const away = token.startsWith('>')
    const need = NEED_OF.get(away ? token.slice(1) : token)
    const into = away ? gates : folds
    if (need) into.set(need, (into.get(need) ?? 0) + 1)
  }
  const muted = new Set([...gates.keys()].map(need => need.key))
  const under = (key: ControlKey) =>
    [...folds]
      .filter(([need]) => need.key === key)
      .map(([need, n]) => <FoldLine key={need.hint} need={need} n={n} />)
  return (
    <div className={styles.rows}>
      <span ref={top} className={styles.rowsTop} aria-hidden />
      {help && <HelpLine key={help} text={help} />}
      {note && <p className={styles.noteLine}>{note}</p>}
      {[...gates].map(([need, n]) => (
        <FoldLine key={need.hint} need={need} n={n} drawn />
      ))}
      {shown.map(key => (
        <Fragment key={key}>
          <ControlSlider slider={sliderFor(key)} muted={muted} />
          {under(key)}
        </Fragment>
      ))}
    </div>
  )
}

function HelpLine({ text }: { text: string }) {
  const [full, setFull] = useState(false)
  return (
    <button
      className={full ? styles.helpFull : styles.help}
      aria-expanded={full}
      onClick={() => setFull(!full)}
    >
      {text}
    </button>
  )
}

function FoldLine({
  need,
  n,
  drawn = false,
}: {
  need: SliderNeed
  n: number
  drawn?: boolean
}) {
  const { writeControl } = useControlsApi()
  const gate = sliderFor(need.key)
  const count = drawn
    ? n === 1
      ? 'this control needs'
      : `these ${n} controls need`
    : n === 1
      ? '1 more control needs'
      : `${n} more controls need`
  return (
    <button
      className={styles.fold}
      title={`click to set "${gate.label}" to ${withUnit(String(need.fix), gate.unit)}`}
      onClick={() => writeControl(need.key, need.fix)}
    >
      {count} {need.hint} · click to set
    </button>
  )
}
