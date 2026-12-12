import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { clamp01 } from '../core/math'
import { publicUrl } from '../publicUrl'
import { cx } from './cx'
import { DemoDialog } from './DemoDialog'
import { Dialog } from './Dialog'
import { BulbIcon, GridIcon, MenuIcon } from './icons'
import {
  PRESETS,
  presetControls,
  presetLabel,
  presetLabelFor,
  waitsForHit,
} from './presets'
import styles from './PresetsSection.module.css'
import { Section } from './Section'
import { usePersistedFlag } from './storage'
import { subtleLoop } from './subtleLoop'
import { ToggleButtonGroup } from './ToggleButtonGroup'
import ui from './ui.module.css'
import { useFavouritePresets } from './useFavouritePresets'
import { useClickWord } from './useMediaQuery'
import { useRecentPresets } from './useRecentPresets'

import type { Controls } from '../core/controls'
import type { PresetDef, PresetWeights } from './presets'
import type { CSSProperties, ReactNode } from 'react'

const LOOP_GROUP = 'Feedback loops'

const STARTERS = [
  'heldGhostsInTheDark',
  'diamondTearInTheDark',
  'theLightIsALapBehind',
  'burnthrough',
  'rainbowStorm',
  'violetTears',
  'crushedContours',
]

const GROUP_ORDER = [
  'Clean',
  LOOP_GROUP,
  'Circuit bent',
  'Past the redline',
  'A/B mixing',
  'Cross-wired',
  'Full board',
  'Tape wear',
  'RF / Broadcast',
  'Sync / Deflection',
  'Decoder',
  'Bad cables',
  'Phosphor / CRT',
  'Switcher',
]

const groupRank = (name: string) => {
  const i = GROUP_ORDER.indexOf(name)
  return i === -1 ? GROUP_ORDER.length : i
}

const starterRank = (p: PresetDef) => (STARTERS.includes(p.name) ? 0 : 1)

const bigGeometry = (p: PresetDef) =>
  subtleLoop(presetControls(p.patch)) ? 0 : 1

const PRESET_GROUPS = PRESETS.reduce<{ name: string; defs: PresetDef[] }[]>(
  (acc, p) => {
    const g = acc.find(x => x.name === p.group)
    if (g === undefined) acc.push({ name: p.group, defs: [p] })
    else g.defs.push(p)
    return acc
  },
  [],
)
  .toSorted((a, b) => groupRank(a.name) - groupRank(b.name))
  .map(g => ({
    ...g,
    defs: g.defs.toSorted(
      (a, b) =>
        starterRank(a) - starterRank(b) ||
        (g.name === LOOP_GROUP ? bigGeometry(a) - bigGeometry(b) : 0),
    ),
  }))

const DRAG_SLOP = 4
const TAP_DRIFT = 12
const DRAG_FULL = 120

const HINT_STORE = 'video_feedback_preset_hint_dismissed'
const ALL_STORE = 'video_feedback_presets_expanded'
const TEXT_STORE = 'video_feedback_presets_as_text'

const SHORTLIST_MAX = 8

function PresetsHelpDialog(props: { onClose: () => void }) {
  return (
    <Dialog title="Presets" size="prose" onClose={props.onClose}>
      <p className={ui.helpText}>
        Each preset sets a whole bank of controls at once, five for a simple
        fault or twenty for a whole-board effect, spread across every stage of
        the chain, because that is what it takes to recreate a particular signal
        fault or device. The line under the presets says what the one you picked
        does and how many controls it moves. “this board” in the bar above then
        lists every one of them as a live row you can drag.
      </p>
      <p className={ui.helpText}>
        The favourite button under the presets keeps the one you picked in a row
        of its own at the top, saved in this browser.
      </p>
      <div className={ui.muted}>
        A mix lasts only until something else changes the board (a slider,
        mutate, a saved preset). Then the fills reset, since a blend can’t be
        traced back to exact amounts.
      </div>
    </Dialog>
  )
}

function SynthOffer(props: { onUseSynth: (() => void) | undefined }) {
  return props.onUseSynth === undefined ? null : (
    <div className={styles.offer}>
      <span>This preset is made for the video synth on source B.</span>
      <button className={cx(ui.btn, ui.btnFlush)} onClick={props.onUseSynth}>
        use synth
      </button>
    </div>
  )
}

function FireOffer(props: { def: PresetDef | undefined; onFire: () => void }) {
  return props.def !== undefined && waitsForHit(props.def) ? (
    <div className={styles.offer}>
      <span>
        This preset rests clean and plays when it is hit. Press t, or:
      </span>
      <button
        className={cx(ui.btn, ui.btnFlush)}
        title="strike every one-shot envelope on the board"
        onClick={props.onFire}
      >
        ⚡ fire
      </button>
    </div>
  ) : null
}

function TileFace(props: { def: PresetDef }) {
  return (
    <>
      <span className={styles.pic}>
        <img
          src={publicUrl(`presetthumbs/${props.def.name}.webp`)}
          width={160}
          height={120}
          loading="lazy"
          draggable={false}
          alt=""
        />
      </span>
      <span className={styles.name}>{presetLabel(props.def)}</span>
    </>
  )
}

function PresetButton(props: {
  def: PresetDef
  tile: boolean
  weight: number
  active: boolean
  edited: boolean
  favourite: boolean
  onApply: (name: string, patch: Partial<Controls>) => void
  onMixStart: () => void
  onMix: (name: string, w: number) => void
  onHover: (name: string | null) => void
}) {
  const dragRef = useRef<{
    pressX: number
    pressY: number
    lastX: number | null
    w: number
    pointerId: number
  } | null>(null)
  const fill: CSSProperties & Record<'--w', string> = {
    '--w': `${Math.round(props.weight * 100)}%`,
  }
  const touches = Object.keys(props.def.patch).length
  const mixable = touches > 0
  const apply = () => props.onApply(props.def.name, props.def.patch)
  return (
    <button
      title={
        mixable
          ? `sets ${touches} controls at once — ${props.def.blurb} Drag sideways to mix it in partially.${props.edited ? ' The board has changed since.' : ''}`
          : props.def.blurb
      }
      style={mixable ? fill : undefined}
      className={
        props.tile
          ? cx(
              styles.tile,
              mixable && styles.tileMixable,
              props.weight > 0 &&
                !(props.active && props.weight >= 1) &&
                styles.tileWeighted,
              props.active && styles.tileOn,
              props.edited && styles.tileEdited,
            )
          : cx(
              ui.btn,
              styles.chip,
              mixable && ui.presetBtn,
              props.active && ui.active,
              props.edited && ui.edited,
            )
      }
      onPointerEnter={() => props.onHover(props.def.name)}
      onFocus={e =>
        e.currentTarget.matches(':focus-visible')
          ? props.onHover(props.def.name)
          : undefined
      }
      onBlur={() => props.onHover(null)}
      onPointerLeave={e => {
        props.onHover(null)
        if (e.pointerType === 'mouse' && e.buttons === 0) dragRef.current = null
      }}
      onPointerDown={
        !mixable
          ? undefined
          : e => {
              if (e.button === 0 && e.isPrimary) {
                e.currentTarget.setPointerCapture(e.pointerId)
                dragRef.current = {
                  pressX: e.clientX,
                  pressY: e.clientY,
                  lastX: null,
                  w: props.weight,
                  pointerId: e.pointerId,
                }
                props.onMixStart()
              }
            }
      }
      onPointerMove={
        !mixable
          ? undefined
          : e => {
              const d = dragRef.current
              if (d !== null) {
                const handEmpty = e.pointerType === 'mouse' && e.buttons === 0
                if (handEmpty || e.pointerId !== d.pointerId) {
                  dragRef.current = null
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId)
                  }
                } else {
                  const from =
                    d.lastX === null &&
                    Math.abs(e.clientX - d.pressX) > DRAG_SLOP
                      ? e.clientX
                      : d.lastX
                  if (from !== null) {
                    d.w = clamp01(d.w + (e.clientX - from) / DRAG_FULL)
                    d.lastX = e.clientX
                    props.onMix(props.def.name, d.w)
                  }
                }
              }
            }
      }
      onPointerUp={
        !mixable
          ? undefined
          : e => {
              const d = dragRef.current
              if (d !== null && d.pointerId === e.pointerId) {
                dragRef.current = null
                const stayed = Math.abs(e.clientY - d.pressY) <= TAP_DRIFT
                if (d.lastX === null && stayed) apply()
              }
            }
      }
      onPointerCancel={
        !mixable
          ? undefined
          : () => {
              dragRef.current = null
            }
      }
      onLostPointerCapture={
        !mixable
          ? undefined
          : () => {
              const d = dragRef.current
              if (d !== null && d.lastX !== null) dragRef.current = null
            }
      }
      onClick={e => {
        if (!mixable || e.detail === 0) apply()
      }}
    >
      {props.favourite ? (
        <span
          className={props.tile ? styles.favMark : styles.favInline}
          role="img"
          aria-label="favourite"
        >
          ★
        </span>
      ) : null}
      {props.tile ? <TileFace def={props.def} /> : presetLabel(props.def)}
      {waitsForHit(props.def) ? (
        <span
          aria-hidden
          className={props.tile ? styles.shotMark : styles.shotInline}
        >
          ⚡ one-shot
        </span>
      ) : null}
      {props.edited ? <span className={styles.editedDot} /> : null}
    </button>
  )
}

function presetButtons(props: {
  active: PresetDef | undefined
  lastPreset: string | null
  weights: PresetWeights
  tiles: boolean
  favourites: ReadonlySet<string>
  noteUse: (name: string) => void
  onApplyPreset: (name: string, patch: Partial<Controls>) => void
  onMixStart: () => void
  onMix: (name: string, w: number) => void
  onHover: (name: string | null) => void
}) {
  return (p: PresetDef) => (
    <PresetButton
      key={p.name}
      def={p}
      tile={props.tiles}
      weight={props.weights.get(p.name) ?? 0}
      active={props.active?.name === p.name}
      edited={props.active === undefined && props.lastPreset === p.name}
      favourite={props.favourites.has(p.name)}
      onApply={(name, patch) => {
        props.noteUse(name)
        props.onApplyPreset(name, patch)
      }}
      onMixStart={props.onMixStart}
      onMix={(name, w) => {
        props.noteUse(name)
        props.onMix(name, w)
      }}
      onHover={props.onHover}
    />
  )
}

function PresetCatalog(props: {
  active: PresetDef | undefined
  lastPreset: string | null
  weights: PresetWeights
  showAll: boolean
  tiles: boolean
  onUseSynth: (() => void) | undefined
  onFire: () => void
  onShowMore: () => void
  onShowLess: () => void
  onApplyPreset: (name: string, patch: Partial<Controls>) => void
  onMixStart: () => void
  onMix: (name: string, w: number) => void
}) {
  const click = useClickWord()
  const [hintDismissed, setHintDismissed] = usePersistedFlag(HINT_STORE)
  const { recent, noteUse } = useRecentPresets()
  const { favourites, toggleFavourite } = useFavouritePresets()
  const [hovered, setHovered] = useState<string | null>(null)

  const live = new Set<string>()
  for (const name of [
    'clean',
    ...[...props.weights].filter(([, w]) => w > 0).map(([n]) => n),
    ...recent,
    ...STARTERS,
  ]) {
    if (live.size < SHORTLIST_MAX && !favourites.has(name)) live.add(name)
  }
  const [pinned, setPinned] = useState<Set<string> | null>(null)
  const picked = pinned ?? live
  const shortlist = PRESETS.filter(
    p => picked.has(p.name) && !favourites.has(p.name),
  )
  const starred = PRESETS.filter(p => favourites.has(p.name))
  const chosen = PRESETS.find(
    p => p.name === (props.active?.name ?? props.lastPreset),
  )

  const hoveredDef = PRESETS.find(
    p =>
      p.name === hovered &&
      (props.showAll || picked.has(p.name) || favourites.has(p.name)),
  )
  const presetCaption = hoveredDef
    ? hoveredDef.blurb
    : props.active
      ? props.active.blurb
      : props.lastPreset === null
        ? hintDismissed
          ? `a bank of controls at once — ${click} one`
          : ''
        : `modified from "${presetLabelFor(props.lastPreset)}"`
  const captionDef = hoveredDef ?? props.active
  const captionTouches =
    captionDef === undefined ? 0 : Object.keys(captionDef.patch).length

  const renderButton = presetButtons({
    ...props,
    favourites,
    noteUse,
    onHover: setHovered,
  })

  return (
    <>
      {hintDismissed ? null : (
        <div className={cx(ui.hint, ui.dismissHint)}>
          <span className={ui.hintIcon}>
            <BulbIcon />
          </span>
          <span>drag a preset sideways to mix it in partially</span>
          <button
            className={ui.hintX}
            title="dismiss this hint"
            aria-label="dismiss hint"
            onClick={() => setHintDismissed(true)}
          >
            ×
          </button>
        </div>
      )}
      {starred.length === 0 ? null : (
        <div className={styles.presetGroup}>
          <div className={styles.grpLabel}>Favourites</div>
          <div className={props.tiles ? styles.tiles : undefined}>
            {starred.map(renderButton)}
          </div>
        </div>
      )}
      {props.showAll ? null : (
        <div
          className={starred.length === 0 ? undefined : styles.presetGroup}
          onPointerEnter={() => setPinned(live)}
          onPointerLeave={() => setPinned(null)}
        >
          {starred.length === 0 ? null : (
            <div className={styles.grpLabel}>Shortlist</div>
          )}
          {props.tiles ? (
            <div className={styles.tiles}>{shortlist.map(renderButton)}</div>
          ) : (
            shortlist.map(renderButton)
          )}
          <button
            className={styles.moreBtn}
            title={`all ${PRESETS.length} presets, grouped by the kind of fault each models`}
            onClick={props.onShowMore}
          >
            {props.tiles ? `show all ${PRESETS.length}` : 'show more…'}
          </button>
        </div>
      )}
      {props.showAll ? (
        <>
          {PRESET_GROUPS.map(grp => (
            <div key={grp.name} className={styles.presetGroup}>
              <div className={styles.grpLabel}>
                {grp.name}
                <button
                  className={styles.grpLess}
                  title="fold the catalog back to your shortlist"
                  onClick={props.onShowLess}
                >
                  show less
                </button>
              </div>
              <div className={props.tiles ? styles.tiles : undefined}>
                {grp.defs.map(renderButton)}
              </div>
            </div>
          ))}
          <button className={styles.moreBtn} onClick={props.onShowLess}>
            show less
          </button>
        </>
      ) : null}
      <div className={props.showAll ? styles.pinned : undefined}>
        <SynthOffer onUseSynth={props.onUseSynth} />
        <FireOffer def={props.active} onFire={props.onFire} />
        <div className={styles.caption} title={presetCaption}>
          {captionTouches === 0 ? null : (
            <span className={styles.captionCount}>
              {captionTouches} controls ·{' '}
            </span>
          )}
          {presetCaption}
        </div>
        {chosen === undefined || chosen.name === 'clean' ? null : (
          <button
            className={cx(
              styles.favBtn,
              favourites.has(chosen.name) && styles.favBtnOn,
            )}
            aria-pressed={favourites.has(chosen.name)}
            onClick={() => toggleFavourite(chosen.name)}
          >
            {favourites.has(chosen.name) ? '★' : '☆'} favourite “
            {presetLabel(chosen)}”
          </button>
        )}
      </div>
    </>
  )
}

export function PresetMatches(props: {
  hits: readonly PresetDef[]
  active: PresetDef | undefined
  lastPreset: string | null
  weights: PresetWeights
  onUseSynth: (() => void) | undefined
  onApplyPreset: (name: string, patch: Partial<Controls>) => void
  onMixStart: () => void
  onMix: (name: string, w: number) => void
}) {
  const [asText] = usePersistedFlag(TEXT_STORE)
  const { noteUse } = useRecentPresets()
  const { favourites } = useFavouritePresets()
  const renderButton = presetButtons({
    ...props,
    tiles: !asText,
    favourites,
    noteUse,
    onHover: () => undefined,
  })
  return props.hits.length === 0 ? null : (
    <div className={styles.presetGroup}>
      <div className={styles.grpLabel}>presets</div>
      <div className={asText ? undefined : styles.tiles}>
        {props.hits.map(renderButton)}
      </div>
      <SynthOffer onUseSynth={props.onUseSynth} />
    </div>
  )
}

export function PresetsSection(props: {
  active: PresetDef | undefined
  lastPreset: string | null
  weights: PresetWeights
  onUseSynth: (() => void) | undefined
  onFire: () => void
  openStage: string | null
  onApplyPreset: (name: string, patch: Partial<Controls>) => void
  onMixStart: () => void
  onMix: (name: string, w: number) => void
  onOpenDemo: (query: string) => void
  saved: ReactNode
}) {
  const [showHelp, setShowHelp] = useState(false)
  const [showDemos, setShowDemos] = useState(false)
  const [showAll, setShowAll] = usePersistedFlag(ALL_STORE)
  const [asText, setAsText] = usePersistedFlag(TEXT_STORE)
  const { active } = props
  const bodyRef = useRef<HTMLDivElement>(null)

  return (
    <>
      <Section
        title="Presets"
        foldOn={props.openStage}
        summary={
          active
            ? presetLabel(active)
            : props.lastPreset === null
              ? undefined
              : `from "${presetLabelFor(props.lastPreset)}"`
        }
        help={({ open }) => (
          <>
            {props.saved}
            {showAll && open ? (
              <button
                className={styles.headerBtn}
                title="fold the catalog back to your shortlist"
                onClick={() => setShowAll(false)}
              >
                show less
              </button>
            ) : null}
            <button
              className={styles.headerBtn}
              title="whole boards from the gallery, sources included"
              onClick={() => setShowDemos(true)}
            >
              demos
            </button>
            <button
              className={styles.helpBtn}
              title="what are presets?"
              onClick={() => setShowHelp(true)}
            >
              ?
            </button>
          </>
        )}
      >
        <div ref={bodyRef}>
          <ToggleButtonGroup
            label="how the presets are shown"
            options={['tiles', 'names']}
            icons={[<GridIcon key="tiles" />, <MenuIcon key="names" />]}
            value={asText ? 1 : 0}
            className={styles.viewSwitch}
            onChange={v => setAsText(v === 1)}
          />
          <PresetCatalog
            key={showAll ? 'catalog' : 'shortlist'}
            active={active}
            lastPreset={props.lastPreset}
            weights={props.weights}
            showAll={showAll}
            tiles={!asText}
            onUseSynth={props.onUseSynth}
            onFire={props.onFire}
            onShowMore={() => setShowAll(true)}
            onShowLess={() => {
              flushSync(() => setShowAll(false))
              bodyRef.current?.scrollIntoView({ block: 'nearest' })
            }}
            onApplyPreset={props.onApplyPreset}
            onMixStart={props.onMixStart}
            onMix={props.onMix}
          />
        </div>
      </Section>
      {showHelp ? (
        <PresetsHelpDialog onClose={() => setShowHelp(false)} />
      ) : null}
      {showDemos ? (
        <DemoDialog
          onOpen={query => props.onOpenDemo(query)}
          onClose={() => setShowDemos(false)}
        />
      ) : null}
    </>
  )
}
