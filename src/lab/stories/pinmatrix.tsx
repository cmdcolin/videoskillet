import { useEffect, useRef, useState } from 'react'

import { UNIPOLAR } from '../../core/signal/modstate'
import { Button, ResetButton } from '../../ui/LabDiagram'
import { DrumKeys } from '../DrumKeys'
import { withDrums } from '../drumMachine'
import { numberCodec } from '../hashParams'
import styles from '../lab.module.css'
import { COLOUR_IN_THE_DARK, wear, wobble } from '../looks'
import { useHashState } from '../useHashState'

import type { ControlKey, Controls, ModSlot } from '../../core/controls'
import type { ModSource } from '../../core/signal/modstate'
import type { Drums } from '../drumMachine'
import type { Codec } from '../hashParams'
import type { StoryProps } from '../story'
import type { CSSProperties, KeyboardEvent } from 'react'

interface Source {
  slug: string
  name: string
  // The column heading, one word so the board stays narrow.
  short: string
  source: ModSource
  // The rate knob's travel. The kick has no knob: the drum sets its rate.
  rate?: { min: number; max: number; start: number }
  pin: string
}

// The rows are the patch board's voltage sources. Each one has its own pin
// colour, as the Synthi's white, red and green pins told the patcher what a
// pin carried.
const SOURCES: readonly Source[] = [
  {
    slug: 'walk',
    name: 'Random walk',
    short: 'Walk',
    source: 'walk',
    rate: { min: 0.1, max: 3, start: 0.5 },
    pin: '#ece6d6',
  },
  {
    slug: 'hold',
    name: 'Sample and hold',
    short: 'Hold',
    source: 'hold',
    rate: { min: 0.1, max: 3, start: 1 },
    pin: '#d65aa8',
  },
  {
    slug: 'chaos',
    name: 'Chaos',
    short: 'Chaos',
    source: 'lorenz',
    rate: { min: 0.1, max: 2, start: 0.4 },
    pin: '#3d9a4f',
  },
  {
    slug: 'env',
    name: 'Envelope',
    short: 'Envelope',
    source: 'trig',
    rate: { min: 0.5, max: 4, start: 1.5 },
    pin: '#e7b324',
  },
  { slug: 'kick', name: 'Kick', short: 'Kick', source: 'hit', pin: '#3f6fd6' },
]

interface Destination {
  slug: string
  name: string
  key: ControlKey
  // How far one pin swings the knob, as a share of the knob's travel.
  depth: number
  range: readonly [number, number]
}

// The columns are knobs on the rig. Each depth is set by render so one pin
// changes the picture hard while the picture mostly holds.
const DESTINATIONS: readonly Destination[] = [
  {
    slug: 'gain',
    name: 'Loop gain',
    key: 'cfbGain',
    depth: 0.05,
    range: [-3, 3],
  },
  {
    slug: 'camera',
    name: 'Camera pan',
    key: 'fbShiftX',
    depth: 0.05,
    range: [-1, 1],
  },
  {
    slug: 'turn',
    name: 'Camera turn',
    key: 'fbRotateDeg',
    depth: 0.01,
    range: [-180, 180],
  },
  {
    slug: 'tint',
    name: 'Tint',
    key: 'tintDeg',
    depth: 0.3,
    range: [-180, 180],
  },
  {
    slug: 'subcarrier',
    name: 'Subcarrier',
    key: 'scDetuneKHz',
    depth: 0.1,
    range: [-200, 200],
  },
  {
    slug: 'line',
    name: 'Line hold',
    key: 'hDetuneHz',
    depth: 0.04,
    range: [-3000, 3000],
  },
  {
    slug: 'field',
    name: 'Field hold',
    key: 'vFreqHz',
    depth: 0.03,
    range: [10, 180],
  },
  {
    slug: 'scramble',
    name: 'Scrambler',
    key: 'scramble',
    depth: 0.7,
    range: [0, 1],
  },
]

// The rig under the board: a colour loop sends part of the picture's colour back
// round the mixer two lines late, and a camera films the set at a slight turn,
// so a pin on its pan streams the trails. Both loops lose a little on every
// lap, so with no pins in the picture holds. The scrambler and the set's holds
// sit at rest until a pin moves them.
const RIG: Partial<Controls> = {
  ...COLOUR_IN_THE_DARK.patch,
  cfbMix: 0.62,
  cfbGain: 1,
  chromaGain: 1.25,
  crtSat: 1.15,
  killThresh: 0,
  hHold: 0.3,
  scrambleMode: 3,
  fbGain: 1.04,
  fbFocus: 0.9,
  fbRotateDeg: 0.4,
  fbZoom: 1.01,
  fbMix: 0.35,
}

const LOOP_WALKS = COLOUR_IN_THE_DARK.mod ?? []

const FIRST_PIN = 20

const cell = (row: number, col: number) => row * DESTINATIONS.length + col

const rowOf = (at: number) => Math.floor(at / DESTINATIONS.length)
const colOf = (at: number) => at % DESTINATIONS.length

const pinName = (at: number) =>
  `${SOURCES[rowOf(at)]!.slug}-${DESTINATIONS[colOf(at)]!.slug}`

const CELLS = SOURCES.length * DESTINATIONS.length

// The pins in the board, by cell, kept in the hash as source-knob pairs.
const pinsCodec: Codec<readonly number[]> = {
  read: text => {
    if (text === '') return []
    const found = text.split(',').map(name => {
      for (let at = 0; at < CELLS; at++) if (pinName(at) === name) return at
      return -1
    })
    return found.includes(-1)
      ? null
      : [...new Set(found)].toSorted((a, b) => a - b)
  },
  write: pins => pins.map(pinName).join(','),
}

const RATED = SOURCES.flatMap(s => (s.rate === undefined ? [] : [s.rate]))

const ratesCodec: Codec<readonly number[]> = {
  read: text => {
    const rates = text.split(',').map(Number)
    return rates.length === RATED.length &&
      rates.every((r, i) => r >= RATED[i]!.min && r <= RATED[i]!.max)
      ? rates
      : null
  },
  write: rates => rates.map(r => `${+r.toFixed(2)}`).join(','),
}

const START_PINS: readonly number[] = [cell(0, 1), cell(2, 2), cell(3, 0)]

const START_RATES = RATED.map(r => r.start)

const rateFor = (row: number, rates: readonly number[]) => {
  const rated = SOURCES.slice(0, row).filter(s => s.rate !== undefined).length
  return SOURCES[row]!.rate === undefined ? 1 : rates[rated]!
}

// One pin is one routing: the row's source into the column's knob.
const slotsFor = (
  pins: readonly number[],
  rates: readonly number[],
  depth: number,
): ModSlot[] => [
  ...LOOP_WALKS,
  ...pins.map(at => {
    const { key, depth: swing, range } = DESTINATIONS[colOf(at)]!
    const row = rowOf(at)
    return wobble(
      FIRST_PIN + at,
      key,
      SOURCES[row]!.source,
      rateFor(row, rates),
      swing * depth,
      range,
    )
  }),
]

const pinColour = (pin: string): CSSProperties & Record<'--pin', string> => ({
  '--pin': pin,
})

const ENVELOPE_ROW = SOURCES.findIndex(s => s.source === 'trig')

const STEPS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

export const PinmatrixPanel = withDrums(function PinmatrixBooth({
  engine,
  onWhack,
  drums,
}: StoryProps & { drums: Drums }) {
  const [pins, setPins] = useHashState('pins', pinsCodec, START_PINS)
  const [rates, setRates] = useHashState('rates', ratesCodec, START_RATES)
  const [depth, setDepth] = useHashState('depth', numberCodec(0, 1.5), 1)
  const holes = useRef<(HTMLButtonElement | null)[]>([])
  const [focusAt, setFocusAt] = useState(pins[0] ?? 0)
  const struck = pins.some(at => rowOf(at) === ENVELOPE_ROW)

  const strike = () => {
    for (const at of pins)
      if (rowOf(at) === ENVELOPE_ROW) engine.fireMod(FIRST_PIN + at)
  }

  useEffect(() =>
    onWhack(() => {
      drums.thump()
      strike()
    }),
  )

  useEffect(() => {
    wear(engine, { patch: RIG, mod: slotsFor(pins, rates, depth) })
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])

  useEffect(() => {
    engine.setModSlots(slotsFor(pins, rates, depth))
    // oxlint-disable-next-line react/exhaustive-deps
  }, [pins, rates, depth])

  const toggle = (at: number) =>
    setPins(
      pins.includes(at)
        ? pins.filter(p => p !== at)
        : [...pins, at].toSorted((a, b) => a - b),
    )

  const move = (e: KeyboardEvent<HTMLButtonElement>, at: number) => {
    const step = STEPS[e.key]
    if (step === undefined) return
    e.preventDefault()
    const row = Math.min(SOURCES.length - 1, Math.max(0, rowOf(at) + step[0]))
    const col = Math.min(
      DESTINATIONS.length - 1,
      Math.max(0, colOf(at) + step[1]),
    )
    const next = cell(row, col)
    setFocusAt(next)
    holes.current[next]?.focus()
  }

  const setRate = (row: number, value: number) => {
    const rated = SOURCES.slice(0, row).filter(s => s.rate !== undefined).length
    setRates(rates.map((r, i) => (i === rated ? value : r)))
  }

  // Each pinned cell fills with its source's live value, read from the bay
  // the last frame ran, so the board shows what each pin is doing right now.
  useEffect(() => {
    let frame = requestAnimationFrame(function draw() {
      const { slots, values } = engine.readModLive()
      slots.forEach((slot, i) => {
        const at = slot.id - FIRST_PIN
        const el = holes.current[at]
        if (el === undefined || el === null) return
        const v = values[i] ?? 0
        const level = UNIPOLAR.has(slot.source) ? v : (v + 1) / 2
        el.style.setProperty('--level', level.toFixed(3))
      })
      frame = requestAnimationFrame(draw)
    })
    return () => cancelAnimationFrame(frame)
  }, [engine])

  return (
    <div className={styles.booth}>
      <DrumKeys drums={drums} />
      <div className={styles.pinScroll}>
        <table className={styles.pinBoard} aria-label="Pin matrix">
          <thead>
            <tr>
              <td />
              {SOURCES.map((s, row) => (
                <th
                  key={s.slug}
                  scope="col"
                  title={s.name}
                  aria-label={s.name}
                  style={pinColour(s.pin)}
                >
                  <span className={styles.pinSource}>{s.short}</span>
                  {s.rate === undefined ? (
                    <span className={styles.pinRateNote}>Beat</span>
                  ) : (
                    <input
                      type="range"
                      className={styles.pinRate}
                      aria-label={`${s.name} rate`}
                      min={s.rate.min}
                      max={s.rate.max}
                      step="0.05"
                      value={rateFor(row, rates)}
                      onChange={e =>
                        setRate(row, Number(e.currentTarget.value))
                      }
                    />
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DESTINATIONS.map((d, col) => (
              <tr key={d.slug}>
                <th scope="row">{d.name}</th>
                {SOURCES.map((s, row) => {
                  const at = cell(row, col)
                  const pinned = pins.includes(at)
                  return (
                    <td key={s.slug} style={pinColour(s.pin)}>
                      <button
                        ref={el => {
                          holes.current[at] = el
                        }}
                        type="button"
                        className={styles.pinHole}
                        aria-label={`${s.name} into ${d.name}`}
                        aria-pressed={pinned}
                        tabIndex={at === focusAt ? 0 : -1}
                        onFocus={() => setFocusAt(at)}
                        onClick={() => toggle(at)}
                        onKeyDown={e => move(e, at)}
                      />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={styles.pinActions}>
        <label className={styles.fader}>
          Depth
          <input
            type="range"
            min="0"
            max="1.5"
            step="0.01"
            value={depth}
            onChange={e => setDepth(Number(e.currentTarget.value))}
          />
        </label>
        <Button type="button" disabled={!struck} onClick={strike}>
          Strike
        </Button>
        <ResetButton
          label="Pull all pins"
          disabled={pins.length === 0}
          onClick={() => setPins([])}
        />
      </div>
    </div>
  )
})
