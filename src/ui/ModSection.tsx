import { useEffect, useEffectEvent, useRef } from 'react'

import { clamp01 } from '../core/math'
import { PASS_THROUGH, UNIPOLAR } from '../core/signal/modstate'
import { useControlsApi } from './ControlsContext'
import { cx } from './cx'
import { MOTION } from './midi'
import styles from './ModSection.module.css'
import {
  bayDef,
  bayKeyFor,
  depthPct,
  gateFlips,
  isBayKey,
  modDetail,
  modReading,
  RATE_MAX,
  targetLabel,
} from './modSlots'
import { useModSlotsApi } from './ModSlotsContext'
import { groupOf, groupOpens, stageOf } from './placement'
import { Section } from './Section'
import { useHold } from './useHold'
import { useMediaQuery } from './useMediaQuery'
import { useTouchTrack } from './useTouchTrack'

import type { ModTarget } from '../core/controls'
import type { UiSlot } from './modSlots'
import type { ReactNode, RefObject } from 'react'

// Everything the bay is driving, and one fader that scales all of it. Shown
// only once something is patched or the gate is dialed on; with an empty bay
// there is nothing to list or scale. The editors stay in the MODULATION box on
// the map, which the footer opens.
export function ModSection(props: {
  moving: boolean
  onToggleMoving: () => void
  openStages: ReadonlySet<string>
  onOpenGroup: (stage: string, group: string) => void
  onOpenBay: () => void
}) {
  const { slots, master, setMaster, stab, stabHz, bpm } = useModSlotsApi()
  const api = useControlsApi()
  const hold = useHold(master, setMaster)
  const coarse = useMediaQuery('(pointer: coarse)')
  const { input: masterInput, handlers: masterHandlers } = useTouchTrack({
    onFraction: f => setMaster(Math.round(f * 100) / 100),
  })

  const patched = slots.filter(
    (s): s is UiSlot & { target: ModTarget } => s.target !== '',
  )
  const driven = patched.filter(s => s.on && s.depth > 0)
  const stilled = patched.filter(s => !s.on && s.depth > 0)
  const gated = stab.hz > 0
  if (patched.length === 0 && !gated) return null

  const rate = stabHz.toFixed(1).replace(/\.0$/, '')
  const gateName = gateFlips(stab) ? 'board flip' : 'stab gate'
  const pct = Math.round(master * 100)
  const summary = hold.frozen
    ? 'frozen'
    : [
        `${driven.length + (gated ? 1 : 0)} moving`,
        stilled.length === 0 ? '' : `${stilled.length} held`,
        `${pct}%`,
      ]
        .filter(s => s !== '')
        .join(' · ')

  const bind = api.bindLabel(MOTION)
  const armed = api.armed === MOTION
  const label = (s: (typeof patched)[number]) =>
    `${targetLabel(s.target)} (${modReading(s, bpm)})`

  return (
    <Section
      title="Modulation"
      summary={summary}
      help={
        <button
          className={cx(styles.count, props.moving && styles.countOn)}
          aria-pressed={props.moving}
          title={[
            driven.length === 0
              ? 'nothing is moving'
              : driven.map(label).join(', '),
            stilled.length === 0
              ? ''
              : `held still: ${stilled.map(label).join(', ')}`,
            props.moving
              ? 'showing every patched row — click to show the whole panel again'
              : 'click to narrow the panel down to every patched row',
          ]
            .filter(s => s !== '')
            .join(' — ')}
          onClick={props.onToggleMoving}
        >
          {`${driven.length} mod`}
          {stilled.length === 0 ? null : (
            <span className={styles.parked}>{`+${stilled.length}`}</span>
          )}
          {gated && stabHz > 0 ? ` ${rate}/s` : null}
        </button>
      }
    >
      <div className={styles.strip}>
        <button
          className={cx(styles.freeze, hold.frozen && styles.frozen)}
          title={
            hold.frozen
              ? 'let the motion run again, from where it stopped'
              : 'hold everything still — each wave keeps its place, so it picks up where it left off'
          }
          onClick={hold.toggle}
        >
          {hold.frozen ? '▶' : '❚❚'}
        </button>
        <label
          className={styles.label}
          htmlFor="motion-amount"
          title="scales the depth of every routing below at once"
        >
          amount
        </label>
        <span className={styles.rangeWrap} {...(coarse ? masterHandlers : {})}>
          <input
            ref={masterInput}
            id="motion-amount"
            className={styles.range}
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={master}
            onChange={e => setMaster(Number(e.target.value))}
          />
        </span>
        <span className={styles.pct}>{`${pct}%`}</span>
        {api.midiReady ? (
          <button
            className={cx(
              styles.bind,
              armed ? styles.bindArmed : bind !== null && styles.bindSet,
            )}
            title={
              bind === null
                ? 'assign a MIDI control'
                : `MIDI CC${bind} — click to relearn`
            }
            onClick={() => api.toggleArm(MOTION)}
          >
            {armed ? 'learn…' : bind === null ? '⚟' : `CC${bind}`}
          </button>
        ) : null}
      </div>
      <RoutingList
        openStages={props.openStages}
        onOpenGroup={props.onOpenGroup}
      >
        {gated ? (
          <li className={cx(styles.item, stabHz === 0 && styles.itemOff)}>
            <span className={styles.target}>{`whole board (${gateName})`}</span>
            <span className={styles.reading}>
              {stabHz === 0 ? 'held' : `${rate}/s`}
            </span>
          </li>
        ) : null}
      </RoutingList>
      <button
        className={styles.open}
        title="open the MODULATION box on the map to edit sources, rates and depths"
        onClick={props.onOpenBay}
      >
        edit in the bay ›
      </button>
    </Section>
  )
}

// Which of slot `i`'s knobs another routing drives.
const wiredKnobs = (slots: readonly UiSlot[], i: number) => ({
  rate:
    !PASS_THROUGH.has(slots[i]!.source) &&
    slots.some(s => s.target === bayKeyFor(i, 'rate')),
  depth: slots.some(s => s.target === bayKeyFor(i, 'depth')),
})

// Where the wires have pushed a routing's knobs this frame. Padded to one
// length whatever the values, and the row reserves that length in `ch`, so a
// readout rewritten every frame never moves the name and meter beside it.
const driveText = (
  wired: { rate: boolean; depth: boolean },
  rateHz: number,
  depth: number,
) => {
  const parts = [
    wired.rate ? `${rateHz.toFixed(2).padStart(5)}Hz` : '',
    wired.depth ? `${String(Math.round(depth * 100)).padStart(3)}%` : '',
  ].filter(t => t !== '')
  return parts.length === 0 ? '' : `→ ${parts.join(' · ')}`
}

const keep =
  (refs: RefObject<Map<number, HTMLSpanElement>>, i: number) =>
  (el: HTMLSpanElement | null) => {
    if (el === null) refs.current.delete(i)
    else refs.current.set(i, el)
  }

function RoutingList(props: {
  openStages: ReadonlySet<string>
  onOpenGroup: (stage: string, group: string) => void
  children: ReactNode
}) {
  const { slots, master, bpm, setEditing, readLive } = useModSlotsApi()
  const dots = useRef(new Map<number, HTMLSpanElement>())
  const drives = useRef(new Map<number, HTMLSpanElement>())

  const draw = useEffectEvent(() => {
    const live = readLive()
    const seen = new Set<number>()
    live?.slots.forEach((e, k) => {
      seen.add(e.id)
      const v = live.values[k] ?? 0
      const at = UNIPOLAR.has(e.source) ? v : (v + 1) / 2
      const dot = dots.current.get(e.id)
      if (dot !== undefined) {
        dot.style.left = `${Math.round(clamp01(at) * 100)}%`
        dot.hidden = false
      }
      const drive = drives.current.get(e.id)
      if (slots[e.id] === undefined || drive === undefined) return
      const text = driveText(wiredKnobs(slots, e.id), e.rateHz, e.depth)
      if (drive.textContent !== text) drive.textContent = text
    })
    for (const [id, dot] of dots.current) if (!seen.has(id)) dot.hidden = true
    for (const [id, drive] of drives.current)
      if (!seen.has(id) && drive.textContent !== '') drive.textContent = ''
  })

  useEffect(() => {
    let frame = 0
    const tick = () => {
      draw()
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <ul className={styles.list}>
      {slots.map((s, i) => {
        if (s.target === '') return null
        const target = s.target
        const off = !s.on || s.depth === 0
        const group = isBayKey(target) ? undefined : groupOf(target)
        const stage = group === undefined ? null : stageOf(group)
        const name = targetLabel(target)
        const drivenTarget = isBayKey(target)
          ? slots[bayDef(target).slot]?.target
          : undefined
        const where =
          group !== undefined
            ? group.name
            : drivenTarget === undefined || drivenTarget === ''
              ? null
              : `of ${targetLabel(drivenTarget)}`
        const groupName =
          where === null ? null : <span className={styles.group}>{where}</span>
        return (
          // Slots are positional; a slot's index is its identity.
          // oxlint-disable-next-line react/no-array-index-key
          <li key={i} className={cx(styles.item, off && styles.itemOff)}>
            {group !== undefined &&
            stage !== null &&
            groupOpens(group, props.openStages) ? (
              <button
                className={styles.target}
                title={`open ${group.name} in ${stage}, with this routing's editor unfolded under ${name}`}
                onClick={() => {
                  props.onOpenGroup(stage, group.name)
                  setEditing(target, true)
                }}
              >
                {name}
                {groupName}
              </button>
            ) : (
              <span
                className={styles.target}
                title={
                  stage === null
                    ? `${name} is a knob on another routing in this list`
                    : `${name} is in ${stage}, which has nothing patched into it — patch something there to reach its row`
                }
              >
                {name}
                {groupName}
              </span>
            )}
            <span className={styles.meter} aria-hidden>
              <span ref={keep(dots, i)} className={styles.dot} hidden />
            </span>
            <span
              className={styles.reading}
              title={`${modDetail(s, bpm)}${s.on ? '' : ' — held still'}`}
            >
              {`${modReading(s, bpm)} · ${
                !s.on
                  ? 'held'
                  : master === 0
                    ? 'frozen'
                    : depthPct(s.depth * master)
              }`}
              <span
                ref={keep(drives, i)}
                className={styles.drive}
                style={{
                  minWidth: `${driveText(wiredKnobs(slots, i), RATE_MAX, 1).length}ch`,
                }}
              />
            </span>
          </li>
        )
      })}
      {props.children}
    </ul>
  )
}
