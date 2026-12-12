import { useRef } from 'react'

import { SOURCE_DESC, SOURCE_KIND } from '../sources/modes'
import { cx } from './cx'
import { MenuItem, Popover } from './Popover'
import styles from './SourceLine.module.css'

import type { SourceBMode, SourceKind, SourceMode } from '../sources/modes'
import type { SlotView } from './slotView'

type Mode = SourceMode | SourceBMode
type Shared = SourceMode & SourceBMode

type Fields = 'tag' | 'mode' | 'name' | 'select'
type DeckA = Pick<SlotView<SourceMode>, Fields>
type DeckB = Pick<SlotView<SourceBMode>, Fields>
type LineDeck = DeckA | DeckB

type Cell = 'pattern' | 'file' | 'camera' | 'archive' | 'more'

const CELLS: readonly Cell[] = ['pattern', 'file', 'camera', 'archive', 'more']

const PATTERNS: readonly Shared[] = [
  'bars',
  'sweep',
  'tv static',
  'vhs static',
  'synth',
]

const MORE_ORDER: readonly SourceKind[] = ['yours', 'live', 'pool', 'bundled']

const SHORT: Record<Mode, string> = {
  none: 'off',
  bars: 'bars',
  sweep: 'sweep',
  'tv static': 'static',
  'vhs static': 'vhs',
  synth: 'synth',
  cat: 'photo',
  portrait: 'portrait',
  'clip-test': 'test clip',
  'wiki-random': 'commons',
  'ia-random': 'archive',
  browse: 'browse',
  teletype: 'text',
  file: 'file',
  library: 'clips',
  url: 'url',
  youtube: 'video url',
  webcam: 'camera',
  screen: 'screen',
}

const TITLE: Record<Cell, string> = {
  pattern: 'bars, sweep, static and the synth — press again for the next',
  file: 'open an image or video',
  camera: 'a webcam or capture device',
  archive: 'a random clip from archive.org — press again for another',
  more: 'a text card, your clips, a URL, a screen share, or a search',
}

const cellOf = (mode: Mode): Cell | null =>
  mode === 'none'
    ? null
    : SOURCE_KIND[mode] === 'pattern'
      ? 'pattern'
      : mode === 'file'
        ? 'file'
        : mode === 'webcam'
          ? 'camera'
          : mode === 'ia-random'
            ? 'archive'
            : 'more'

const nextPattern = (mode: Mode): Shared =>
  PATTERNS[(PATTERNS.findIndex(p => p === mode) + 1) % PATTERNS.length] ??
  'bars'

const cellLabel = (deck: Pick<LineDeck, 'mode' | 'name'>, cell: Cell) =>
  cellOf(deck.mode) !== cell
    ? cell
    : cell === 'file' && deck.name !== ''
      ? deck.name
      : cell === 'pattern'
        ? `${SHORT[deck.mode]} ›`
        : cell === 'archive'
          ? 'archive ↻'
          : SHORT[deck.mode]

const edge = (i: number, n: number) =>
  cx(i % 5 === 0 && styles.first, (i % 5 === 4 || i === n - 1) && styles.last)

function Line(props: {
  deck: LineDeck
  more: readonly Shared[]
  onSwitch?: () => void
}) {
  const { deck } = props
  const listRef = useRef<HTMLDivElement>(null)
  const fitList = () => {
    const el = listRef.current
    const win = el?.ownerDocument.defaultView
    if (el && win)
      el.style.maxHeight = `${Math.max(140, win.innerHeight - el.getBoundingClientRect().top - 12)}px`
  }
  const off = deck.mode === 'none'
  const lit = cellOf(deck.mode)
  const press = (cell: Exclude<Cell, 'more'>) => {
    if (cell === 'pattern')
      deck.select(lit === 'pattern' ? nextPattern(deck.mode) : 'bars')
    else if (cell === 'file') deck.select('file')
    else if (cell === 'camera') deck.select('webcam')
    else deck.select('ia-random')
  }
  return (
    <div className={styles.row} role="group" aria-label={`source ${deck.tag}`}>
      {props.onSwitch === undefined ? (
        <span className={styles.tag}>{deck.tag}</span>
      ) : (
        <button
          type="button"
          className={cx(styles.tag, styles.switch)}
          aria-pressed={!off}
          title={off ? `turn ${deck.tag} on` : `turn ${deck.tag} off`}
          onClick={props.onSwitch}
        >
          {deck.tag}
        </button>
      )}
      {CELLS.map((cell, i) => {
        const className = cx(
          styles.cell,
          edge(i, CELLS.length),
          off && styles.off,
          lit === cell && styles.on,
        )
        const title = off ? `start ${deck.tag} on ${cell}` : TITLE[cell]
        return cell === 'more' ? (
          <Popover
            key={cell}
            onOpen={fitList}
            trigger={attrs => (
              <button
                type="button"
                className={className}
                popoverTarget={attrs.popoverTarget}
                style={attrs.style}
                aria-pressed={lit === cell}
                title={title}
              >
                <span className={styles.label}>{cellLabel(deck, cell)} ▾</span>
              </button>
            )}
          >
            {id => (
              <div ref={listRef} className={styles.list}>
                {props.more.map(m => (
                  <MenuItem
                    key={m}
                    icon={deck.mode === m ? '✓' : ''}
                    label={SHORT[m]}
                    hint=""
                    title={SOURCE_DESC[m]}
                    closes={id}
                    onClick={() => deck.select(m)}
                  />
                ))}
              </div>
            )}
          </Popover>
        ) : (
          <button
            key={cell}
            type="button"
            className={className}
            aria-pressed={lit === cell}
            title={title}
            onClick={() => press(cell)}
          >
            <span className={styles.label}>{cellLabel(deck, cell)}</span>
          </button>
        )
      })}
    </div>
  )
}

export function SourceLine(props: {
  a: DeckA
  b: DeckB
  offered: readonly Mode[]
}) {
  const more = props.offered
    .filter((m): m is Shared => m !== 'none' && cellOf(m) === 'more')
    .toSorted(
      (x, y) =>
        MORE_ORDER.indexOf(SOURCE_KIND[x]) - MORE_ORDER.indexOf(SOURCE_KIND[y]),
    )
  return (
    <div className={styles.grid}>
      <Line deck={props.a} more={more} />
      <Line
        deck={props.b}
        more={more}
        onSwitch={() =>
          props.b.select(props.b.mode === 'none' ? 'bars' : 'none')
        }
      />
    </div>
  )
}
