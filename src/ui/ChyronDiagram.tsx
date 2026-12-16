import { use, useState } from 'react'

import { BusZoom } from './BusZoom'
import { BypassContext } from './bypass'
import own from './ChyronDiagram.module.css'
import { NEEDS, needMet } from './controls'
import { ControlStoreContext, useControlsApi } from './ControlsContext'
import { stageBoxes, useReadings, useSelectedBox } from './diagram'
import styles from './Diagram.module.css'
import {
  Boxes,
  BoxRows,
  Diagram,
  Label,
  Plate,
  Pressable,
  Wire,
} from './DiagramParts'
import {
  CAPTION_KEYS,
  CAPTION_OPENS,
  CC_BENDS,
  CG_BENDS,
  CHYRON_KEYS,
  CHYRON_OPENS,
} from './schematicKeys'

import type { ControlKey } from '../core/controls'
import type { Hold } from './BusZoom'
import type { KeyboardEvent } from 'react'

type Opens = Record<string, readonly ControlKey[]>

const CAPTION_READS: readonly ControlKey[] = [...CAPTION_KEYS, 'cc']

const WIDTH = 340
const GAP = 3
const SAMPLE_ROW = [0, 1, 1, 0, 0, 1, 1, 0]

// Enter and space press a line, as they press any button.
const pressKeys = (act: () => void) => (e: KeyboardEvent<SVGGElement>) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    if (!e.repeat) act()
  }
}

// A bus drawn as its lines, bit 0 at the bottom. A held line is tied to a rail
// or to ground at a junction, and a crossed pair swaps places partway along.
// The plate round the bus opens its wide strip, and each line is a control of
// its own: a press on a line holds it, and a press on the column of nodes
// where the lines can cross crosses that pair.
function Bus({
  id,
  x,
  y,
  len,
  n,
  chip,
  prefix,
  hold,
  cross,
  selected,
  onSelect,
  onLine,
  onCross,
}: {
  id: string
  x: number
  y: number
  len: number
  n: number
  chip: string
  prefix: string
  hold: Hold | null
  cross: number | null
  selected: boolean
  onSelect: (id: string) => void
  onLine: (bit: number) => void
  onCross?: (low: number) => void
}) {
  const top = y - ((n - 1) * GAP) / 2
  const bottom = top + (n - 1) * GAP
  const at = (bit: number) => top + (n - 1 - bit) * GAP
  const end = x + len
  const hx = x + len * 0.25
  const cx = x + len * 0.7
  const crossed = (bit: number) =>
    cross !== null && (bit === cross || bit === cross + 1)
  const line = (bit: number) => {
    if (!crossed(bit)) return `M${x} ${at(bit)} H${end}`
    const other = bit === cross ? bit + 1 : bit - 1
    return `M${x} ${at(bit)} H${cx - 4} L${cx + 4} ${at(other)} H${end}`
  }
  const name = (bit: number) => `${chip} ${prefix}${bit}`
  return (
    <g>
      <Pressable name={id} selected={selected} onSelect={() => onSelect(id)}>
        <title>{`${id} — ${BUS_HELP[id]}`}</title>
        <rect
          x={x}
          y={top - 15}
          width={len}
          height={bottom - top + 30}
          rx={3}
          className={selected ? own.hitOpen : own.hit}
        />
        {hold && (
          <Label x={hx} y={top - 7} anchor="middle" on>
            {`${prefix}${hold.bit}`}
          </Label>
        )}
        {cross !== null && (
          <Label x={cx} y={top - 7} anchor="middle" on>
            {`${prefix}${cross}⇄${prefix}${cross + 1}`}
          </Label>
        )}
        <Label x={x + len / 2} y={bottom + 12} anchor="middle">
          {`${prefix}0–${prefix}${n - 1}`}
        </Label>
      </Pressable>
      {Array.from({ length: n }, (_, bit) => {
        const held = hold?.bit === bit
        return (
          <g
            key={bit}
            className={own.line}
            role="button"
            tabIndex={0}
            aria-label={name(bit)}
            aria-pressed={held}
            onClick={() => onLine(bit)}
            onKeyDown={pressKeys(() => onLine(bit))}
          >
            <title>
              {held
                ? `${name(bit)} held ${hold.high ? 'high' : 'low'}`
                : `hold ${name(bit)}`}
            </title>
            <rect
              x={x}
              y={at(bit) - GAP / 2}
              width={len}
              height={GAP}
              className={own.lineHit}
            />
            <Wire d={line(bit)} look={crossed(bit) || held ? 'on' : 'plain'} />
            <circle cx={hx} cy={at(bit)} r={1.25} className={own.pad} />
          </g>
        )
      })}
      {hold && (
        <>
          <path
            className={own.rail}
            d={
              hold.high
                ? `M${hx} ${at(hold.bit)} V${top - 4} M${hx - 3} ${top - 4} H${hx + 3}`
                : `M${hx} ${at(hold.bit)} V${bottom + 3} M${hx - 3} ${bottom + 3} H${hx + 3} M${hx - 2} ${bottom + 5} H${hx + 2} M${hx - 1} ${bottom + 7} H${hx + 1}`
            }
          />
          <circle cx={hx} cy={at(hold.bit)} r={1.8} className={own.junction} />
        </>
      )}
      {onCross === undefined
        ? null
        : Array.from({ length: n - 1 }, (_, low) => {
            const on = cross === low
            const mid = (at(low) + at(low + 1)) / 2
            const act = () => onCross(low)
            return (
              <g
                key={`x${low}`}
                className={own.line}
                role="button"
                tabIndex={0}
                aria-label={`${chip} ${prefix}${low}–${prefix}${low + 1} crossing`}
                aria-pressed={on}
                onClick={act}
                onKeyDown={pressKeys(act)}
              >
                <title>{`cross ${name(low)} and ${prefix}${low + 1}`}</title>
                <rect
                  x={cx - 4}
                  y={mid - GAP / 2}
                  width={8}
                  height={GAP}
                  className={own.lineHit}
                />
                <circle
                  cx={cx}
                  cy={mid}
                  r={1.25}
                  className={on ? own.junction : own.pad}
                />
              </g>
            )
          })}
    </g>
  )
}

// A single wire standing for a bus, slashed with how many lines it carries.
function Slash({ x, y, n }: { x: number; y: number; n: number }) {
  return (
    <>
      <path d={`M${x - 3} ${y + 4} L${x + 3} ${y - 4}`} className={own.slash} />
      <text x={x + 4} y={y + 10} className={own.width}>
        {n}
      </text>
    </>
  )
}

const M1 = 25
const C1 = 54
const M2 = 89
const ONE = 20
const TWO = 33
const SHIFT = { x: 242, y: M2 - 20, w: 66, h: 40 }
const DOTS_X = SHIFT.x + SHIFT.w / 2
const KEY_R = 132
const KEYER = { x: DOTS_X - 25, w: 50 }
const MIX = { x: 150, w: 40 }
const CC_C2 = 120
const CC_R = 140
const CAPTION = { x: 120, w: 78 }

const BUS_HELP: Record<string, string> = {
  'page bus':
    'Seven address lines into the page memory: A0–A4 the column, A5–A6 the row. A held line puts a character in a cell it was never written to.',
  'address bus':
    'Eleven address lines into the font ROM. The low lines carry the dot row and the high ones the character, so a bend low in the bus scrambles rows and a bend high in it swaps characters.',
  'data bus':
    'Eight data lines, one per dot across a row of the glyph. A held line stripes a column down every character.',
}

const isBus = (id: string | null): id is string =>
  id !== null && Object.hasOwn(BUS_HELP, id)

// The character generator's data path, from the page memory that holds the
// text to the mixer that lays it on the picture, with each bend wired into the
// bus or counter it cuts. The caption decoder in the set carries the same part,
// so it draws the same chip and swaps the keyer for the box it paints.
function CharGen({
  cg,
  rows,
  first,
}: {
  cg: boolean
  rows: boolean
  first: string | null
}) {
  const b = cg ? CG_BENDS : CC_BENDS
  const opens = cg ? CHYRON_OPENS : CAPTION_OPENS
  const r = useReadings(cg ? CHYRON_KEYS : CAPTION_READS)
  const pick = useSelectedBox(first)
  const [lastBus, setLastBus] = useState(() =>
    isBus(pick.selected) ? pick.selected : isBus(first) ? first : null,
  )
  const zoom = isBus(pick.selected) ? pick.selected : rows ? null : lastBus
  const off = r.value(cg ? 'cgMix' : 'cc') <= 0
  const box = stageBoxes(opens as Opens, TWO, r)
  const held = (key: ControlKey): Hold | null => {
    const v = Math.round(r.value(key))
    return v === 0 ? null : { bit: Math.abs(v) - 1, high: v > 0 }
  }
  const crossAt = (key: ControlKey) => {
    const v = Math.round(r.value(key))
    return v === 0 ? null : v - 1
  }
  const dataHold = held(b.romData)
  const { writeControl } = useControlsApi()
  const store = use(ControlStoreContext)
  const bench = use(BypassContext) !== null
  // A bend behind a shut gate shows nothing, so taking hold of a line opens
  // every gate up its chain first: the CG's fade, or the decoder and line 21.
  const bend = (key: ControlKey, value: number) => {
    const c = store.get()
    for (let need = NEEDS[key]; need; need = NEEDS[need.key]) {
      if (!needMet(need, c)) writeControl(need.key, need.fix)
    }
    writeControl(key, value)
  }
  const tie = (key: ControlKey, bit: number) =>
    bend(key, Math.round(r.value(key)) === bit + 1 ? 0 : bit + 1)
  const tieData = (bit: number) => {
    const v = Math.round(r.value(b.romData))
    bend(b.romData, v === bit + 1 ? -(bit + 1) : v === -(bit + 1) ? 0 : bit + 1)
  }

  const boxes = [
    box(
      'raster',
      { x: 0, w: 50 },
      M1,
      'raster',
      cg
        ? 'Where the block starts on the picture and how many samples each font dot takes. The raster position drives both counters.'
        : 'The decoder paints on the set’s own raster, at a fixed place and size.',
    ),
    box(
      'page counter',
      { x: 62, w: 56 },
      M1,
      'page\ncounter',
      'Walks the page memory as the raster crosses the block. A slipping counter walks the page through itself a cell at a time.',
    ),
    box(
      'page ram',
      { x: 176, w: 46 },
      M1,
      'page\nRAM',
      'Four rows of thirty-two character codes.',
    ),
    box(
      'char counter',
      { x: 0, w: 56 },
      M2,
      'char\ncounter',
      'Forms the font address: the character code times the cell-height strap, plus the dot row. Its count slips when a frame or line reset arrives late.',
    ),
    box(
      'font rom',
      { x: 136, w: 62 },
      M2,
      'font ROM\n2K×8',
      'A 2 KiB EPROM: eleven address lines in, eight data lines out. Cells that have lost their charge read back as the erased state.',
    ),
  ]
  if (cg) {
    boxes.push(
      box(
        'keyer',
        KEYER,
        KEY_R,
        'keyer',
        "Turns the dots into a key. The key-processing amplifier's bandwidth softens its edge, and the slicer cuts it at the clip level, which sets the stroke weight. Timing trims the key against the fill, so off zero the matte slides off the letters. Edge ORs in a copy of the key delayed by samples and lines, for the border and drop shadow. Invert cuts the key the other way, which leaves letter-shaped holes in a full-frame fill.",
        { h: ONE },
      ),
      box(
        'mix',
        MIX,
        KEY_R,
        'mix',
        'Lays the fill, the characters as video at the fill level, over program wherever the key is open.',
        { h: ONE },
      ),
    )
  } else {
    boxes.push(
      box(
        'caption box',
        CAPTION,
        CC_R,
        'caption box',
        'A black box behind the cells the decoder received, and the characters in white over it.',
        { h: ONE },
      ),
    )
  }
  const open = (opens as Opens)[pick.selected ?? '']
  const bus = (id: string) => ({
    id,
    selected: pick.selected === id,
    onSelect: (picked: string) => {
      setLastBus(picked)
      if (rows || pick.selected !== picked) pick.toggle(picked)
    },
  })
  // A line pressed in the drawing also brings its bus's strip up on a page
  // with no rows, so the wide strip shows the line just held.
  const onBus =
    <T,>(id: string, act: (at: T) => void) =>
    (at: T) => {
      if (!rows) {
        setLastBus(id)
        if (pick.selected !== id) pick.toggle(id)
      }
      act(at)
    }
  return (
    <>
      <Diagram
        width={WIDTH}
        height={cg ? KEY_R + 28 : CC_R + 18}
        label={
          cg ? 'character generator data path' : 'caption decoder data path'
        }
      >
        {arrow => (
          <g>
            <Wire arrow={arrow} d={`M50 ${M1} H62`} />
            <Wire arrow={arrow} d={`M334 ${M1} H222`} />
            <Label x={278} y={M1 - 5} anchor="middle">
              {cg ? 'caption text' : 'line 21 data'}
            </Label>
            <Wire
              arrow={arrow}
              d={`M199 ${M1 + TWO / 2} V${C1} H42 V${M2 - TWO / 2}`}
            />
            <Slash x={164} y={C1} n={7} />
            <Label x={52} y={C1 - 4}>
              code
            </Label>
            <Wire arrow={arrow} d={`M14 ${M1 + TWO / 2} V${M2 - TWO / 2}`} />
            <Label x={18} y={C1 + 4}>
              row
            </Label>
            <Wire
              arrow={arrow}
              d={
                cg
                  ? `M${DOTS_X} ${SHIFT.y + SHIFT.h} V${KEY_R - ONE / 2}`
                  : `M${DOTS_X} ${SHIFT.y + SHIFT.h} V${CC_C2} H${CAPTION.x + CAPTION.w / 2} V${CC_R - ONE / 2}`
              }
            />
            <Label x={DOTS_X - 4} y={SHIFT.y + SHIFT.h + 8} anchor="end">
              dots
            </Label>
            <Bus
              {...bus('page bus')}
              x={118}
              y={M1}
              len={58}
              n={7}
              chip="page"
              prefix="A"
              hold={held(b.pageAddr)}
              cross={null}
              onLine={onBus('page bus', bit => tie(b.pageAddr, bit))}
            />
            <Bus
              {...bus('address bus')}
              x={56}
              y={M2}
              len={80}
              n={11}
              chip="ROM"
              prefix="A"
              hold={held(b.romAddr)}
              cross={crossAt(b.romCross)}
              onLine={onBus('address bus', bit => tie(b.romAddr, bit))}
              onCross={onBus('address bus', low => tie(b.romCross, low))}
            />
            <Bus
              {...bus('data bus')}
              x={198}
              y={M2}
              len={44}
              n={8}
              chip="ROM"
              prefix="D"
              hold={dataHold}
              cross={null}
              onLine={onBus('data bus', tieData)}
            />
            <g>
              <title>
                shift reg — Loads a row of eight dots and clocks them out one
                per dot.
              </title>
              {bench ? null : (
                <Plate x={SHIFT.x} y={SHIFT.y} w={SHIFT.w} h={SHIFT.h} inert />
              )}
              <text
                x={SHIFT.x + SHIFT.w / 2}
                y={SHIFT.y + 15}
                textAnchor="middle"
                className={styles.name}
              >
                shift reg
              </text>
              {SAMPLE_ROW.map((lit, i) => {
                const forced = dataHold?.bit === i ? dataHold : null
                const look = forced
                  ? forced.high
                    ? own.cellHigh
                    : own.cellLow
                  : lit
                    ? own.cellLit
                    : own.cell
                return (
                  <rect
                    key={i}
                    x={SHIFT.x + 13 + i * 5}
                    y={SHIFT.y + 23}
                    width={5}
                    height={8}
                    className={look}
                  />
                )
              })}
            </g>
            {cg ? (
              <>
                <Label x={0} y={KEY_R + 4}>
                  program
                </Label>
                <Wire arrow={arrow} d={`M48 ${KEY_R} H${MIX.x}`} />
                <Wire
                  arrow={arrow}
                  d={`M${KEYER.x} ${KEY_R} H${MIX.x + MIX.w}`}
                />
                <Label
                  x={(KEYER.x + MIX.x + MIX.w) / 2}
                  y={KEY_R - 4}
                  anchor="middle"
                >
                  key
                </Label>
                <Wire
                  arrow={arrow}
                  d={`M${MIX.x + MIX.w / 2} ${KEY_R + ONE / 2} V${KEY_R + 24}`}
                />
                <Label x={MIX.x + MIX.w / 2 + 6} y={KEY_R + 25}>
                  {off ? 'faded out · press mix' : 'out'}
                </Label>
              </>
            ) : (
              <>
                <Label x={0} y={CC_R + 4}>
                  picture
                </Label>
                <Wire arrow={arrow} d={`M44 ${CC_R} H${CAPTION.x}`} />
                <Wire
                  arrow={arrow}
                  d={`M${CAPTION.x + CAPTION.w} ${CC_R} H${CAPTION.x + CAPTION.w + 34}`}
                />
                <Label x={CAPTION.x + CAPTION.w + 38} y={CC_R + 4}>
                  {off ? 'captions off' : 'to the tube'}
                </Label>
              </>
            )}
            <Boxes boxes={boxes} pick={pick} />
          </g>
        )}
      </Diagram>
      {zoom === 'page bus' ? (
        <BusZoom
          title="page RAM address"
          chip="page"
          prefix="A"
          n={7}
          hold={held(b.pageAddr)}
          toGround={false}
          onLine={bit => tie(b.pageAddr, bit)}
        />
      ) : zoom === 'address bus' ? (
        <BusZoom
          title="font ROM address"
          chip="ROM"
          prefix="A"
          n={11}
          hold={held(b.romAddr)}
          cross={crossAt(b.romCross)}
          toGround={false}
          onLine={bit => tie(b.romAddr, bit)}
          onCross={low => tie(b.romCross, low)}
        />
      ) : zoom === 'data bus' ? (
        <BusZoom
          title="font ROM data"
          chip="ROM"
          prefix="D"
          n={8}
          hold={dataHold}
          toGround
          onLine={tieData}
        />
      ) : null}
      <BoxRows
        keys={open !== undefined && (!rows || isBus(pick.selected)) ? [] : open}
        help={
          boxes.find(x => x.id === pick.selected)?.help ??
          BUS_HELP[pick.selected ?? '']
        }
      />
    </>
  )
}

export function ChyronDiagram() {
  return <CharGen cg rows first="mix" />
}

// The same drawing with no rows under it: a box says what it does and a bus
// still opens wide, so a page outside the panel can bend the box by hand. The
// last bus opened stays open while other boxes are pressed, because its lines
// are the only controls on the page.
export function ChyronBends({
  first = 'address bus',
}: {
  first?: 'page bus' | 'address bus' | 'data bus'
}) {
  return <CharGen cg rows={false} first={first} />
}

export function CaptionDiagram() {
  return <CharGen cg={false} rows first={null} />
}
