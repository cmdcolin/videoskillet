import { describe, expect, it } from 'vitest'

import { rngFor } from '../rng'
import { EAR_RATE, hear } from './songear'
import { BAR } from './songscore'

const FOUR = [0, 4, 8, 12]

interface Part {
  bars: number
  kick: readonly number[]
  clap?: readonly number[]
  hat?: readonly number[]
}

// Mixes a song from its parts: a falling sine for the kick, noise for the clap
// and the hats, and a held bass note under all of it as loud as the kick's
// tail, which is what hides a kick from the live detector.
const song = (bpm: number, begins: number, parts: readonly Part[]) => {
  const step = 15 / bpm
  const bars = parts.flatMap(p => Array.from({ length: p.bars }, () => p))
  const rand = rngFor(5)
  const out = new Float32Array(
    Math.ceil((begins + bars.length * BAR * step) * EAR_RATE),
  )
  const add = (at: number, seconds: number, wave: (t: number) => number) => {
    const from = Math.round(at * EAR_RATE)
    for (let i = 0; i < seconds * EAR_RATE && from + i < out.length; i++)
      out[from + i]! += wave(i / EAR_RATE)
  }
  add(0, out.length / EAR_RATE, t => 0.25 * Math.sin(2 * Math.PI * 55 * t))
  let was = 0
  const hiss = (t: number, size: number, fall: number) => {
    const v = rand() * 2 - 1
    const high = v - was
    was = v
    return high * size * Math.exp(-t * fall)
  }
  bars.forEach((part, bar) => {
    const at = (n: number) => begins + (bar * BAR + n) * step
    for (const n of part.kick)
      add(
        at(n),
        0.3,
        t =>
          0.8 *
          Math.exp(-t * 9) *
          Math.sin(2 * Math.PI * (45 * t + 6 * (1 - Math.exp(-t * 18)))),
      )
    for (const n of part.clap ?? []) add(at(n), 0.2, t => hiss(t, 0.35, 14))
    for (const n of part.hat ?? []) add(at(n), 0.05, t => hiss(t, 0.15, 80))
  })
  return out
}

const stepsOf = (
  parts: readonly Part[],
  voice: (p: Part) => readonly number[],
) =>
  parts
    .flatMap(p => Array.from({ length: p.bars }, () => p))
    .flatMap((p, bar) => voice(p).map(n => bar * BAR + n))

const TECHNO: readonly Part[] = [
  { bars: 8, kick: FOUR, hat: [2, 6, 10, 14] },
  { bars: 4, kick: [], hat: [2, 6, 10, 14] },
  { bars: 8, kick: FOUR, clap: [4, 12], hat: [2, 6, 10, 14] },
]

describe('hear', () => {
  const heard = hear(song(133, 0.31, TECHNO))!

  it('finds the tempo and the moment the first bar starts', () => {
    expect(heard.bpm).toBeCloseTo(133, 1)
    expect(Math.abs(heard.start! - 0.31)).toBeLessThan(0.006)
  })

  it('finds every kick under a held bass note, and none in the break', () => {
    expect(heard.kick).toEqual(stepsOf(TECHNO, p => p.kick))
  })

  it('takes the claps as the backbeat, and the offbeat hats where none plays', () => {
    expect(heard.backbeat).toEqual(stepsOf(TECHNO, p => p.clap ?? p.hat ?? []))
  })

  it('finds a broken kick between the beats', () => {
    const parts = [
      { bars: 16, kick: [0, 6, 10], clap: [4, 12], hat: [2, 6, 10, 14] },
    ]
    const broken = hear(song(120, 0.1, parts))!
    expect(broken.bpm).toBeCloseTo(120, 1)
    // The break has no change to place its bars by, so compare the spacing.
    const gaps = (steps: readonly number[]) =>
      steps.slice(1).map((s, i) => s - steps[i]!)
    expect(
      gaps(broken.kick)
        .slice(0, 12)
        .toSorted((a, b) => a - b),
    ).toEqual(
      gaps(stepsOf(parts, p => p.kick))
        .slice(0, 12)
        .toSorted((a, b) => a - b),
    )
  })

  it('hears no score in kicks that keep no time, or in a held chord', () => {
    const rand = rngFor(9)
    const loose = new Float32Array(EAR_RATE * 40)
    for (let at = 0.3; at < 39; at += 0.25 + rand() * 0.6)
      for (let i = 0; i < 0.3 * EAR_RATE; i++) {
        const t = i / EAR_RATE
        const k = Math.round(at * EAR_RATE) + i
        if (k < loose.length)
          loose[k]! +=
            Math.exp(-t * 9) *
            Math.sin(2 * Math.PI * (45 * t + 6 * (1 - Math.exp(-t * 18))))
      }
    expect(hear(loose)).toBeNull()
    expect(
      hear(
        loose.map((_, i) => 0.3 * Math.sin((2 * Math.PI * 110 * i) / EAR_RATE)),
      ),
    ).toBeNull()
    expect(hear(new Float32Array(EAR_RATE * 20))).toBeNull()
  })

  it('starts the beat on the kick when a softer bass note plays on every other sixteenth', () => {
    const step = 15 / 138
    const begins = 0.3
    const out = new Float32Array(
      Math.ceil((begins + 16 * BAR * step) * EAR_RATE),
    )
    for (let n = 0; n < 16 * BAR; n++) {
      const from = Math.round((begins + n * step) * EAR_RATE)
      const seconds = n % 4 === 0 ? 0.3 : step * 0.9
      for (let i = 0; i < seconds * EAR_RATE && from + i < out.length; i++) {
        const t = i / EAR_RATE
        const edge = Math.min(1, t / 0.004, (seconds - t) / 0.004)
        out[from + i]! +=
          n % 4 === 0
            ? 0.8 *
              Math.exp(-t * 9) *
              Math.sin(2 * Math.PI * (48 * t + 6 * (1 - Math.exp(-t * 18))))
            : 0.35 *
              edge *
              (Math.sin(2 * Math.PI * 55 * t) +
                0.4 * Math.sin(2 * Math.PI * 110 * t))
      }
    }
    const rolling = hear(out)!
    const beat = 4 * step
    const off = (rolling.start! + rolling.kick[0]! * step - begins) / beat
    expect(Math.abs(off - Math.round(off)) * beat).toBeLessThan(0.02)
  })

  // A drum machine's kick, the same kick behind a filter that takes the top off
  // it, and a plucked bass that starts as sharply.
  const KICK = (t: number) =>
    0.6 *
    Math.exp(-t * 14) *
    Math.sin(2 * Math.PI * (48 * t + 6 * (1 - Math.exp(-t * 45))))
  const FILTERED = (() => {
    const made = Float32Array.from({ length: 0.25 * EAR_RATE }, (_, i) =>
      KICK(i / EAR_RATE),
    )
    const keep = 1 - Math.exp((-2 * Math.PI * 200) / EAR_RATE)
    for (let pole = 0; pole < 4; pole++) {
      let level = 0
      made.forEach((v, i) => {
        level += (v - level) * keep
        made[i] = level
      })
    }
    return (t: number) => made[Math.round(t * EAR_RATE)] ?? 0
  })()
  const pluck = (size: number) => (t: number) =>
    size *
    Math.min(1, t / 0.002) *
    Math.exp(-t * 6) *
    [1, 2, 3].reduce(
      (sum, h) => sum + Math.sin(2 * Math.PI * 62 * h * t) / h,
      0,
    )
  const played = (
    bpm: number,
    begins: number,
    bars: number,
    notes: readonly {
      sound: (t: number) => number
      seconds: number
      plays: (step: number) => boolean
    }[],
  ) => {
    const step = 15 / bpm
    const out = new Float32Array(
      Math.ceil((begins + bars * BAR * step) * EAR_RATE),
    )
    for (const { sound, seconds, plays } of notes)
      for (let n = 0; n < bars * BAR; n++)
        if (plays(n)) {
          const from = Math.round((begins + n * step) * EAR_RATE)
          for (let i = 0; i < seconds * EAR_RATE && from + i < out.length; i++)
            out[from + i]! += sound(i / EAR_RATE)
        }
    return out
  }
  // The steps a score's kicks fall on in the song, and how late they are there.
  const placed = (
    found: NonNullable<ReturnType<typeof hear>>,
    bpm: number,
    begins: number,
  ) => {
    const at = found.kick.map(
      k => (found.start! + (k * 15) / found.bpm - begins) / (15 / bpm),
    )
    return {
      steps: at.map(v => Math.round(v) + 0),
      late: Math.max(...at.map(v => Math.abs(v - Math.round(v)))) * (15 / bpm),
    }
  }
  const stepsWhere = (bars: number, plays: (step: number) => boolean) =>
    Array.from({ length: bars * BAR }, (_, n) => n).filter(plays)

  it('finds the kick and not the louder bass note that answers it', () => {
    const kicks = (n: number) => n % 4 === 0
    const found = placed(
      hear(
        played(126, 0.3, 24, [
          { sound: KICK, seconds: 0.25, plays: kicks },
          { sound: pluck(0.5), seconds: 0.22, plays: n => n % 4 === 2 },
        ]),
      )!,
      126,
      0.3,
    )
    expect(found.steps).toEqual(stepsWhere(24, kicks))
    expect(found.late).toBeLessThan(0.006)
  })

  it('hears no score in a bassline with no kick', () => {
    const line = [55, 65.4, 73.4, 55, 49, 58.3]
    const at = [0, 3, 6, 8, 11, 14]
    expect(
      hear(
        played(
          124,
          0.37,
          40,
          line.map((hz, i) => ({
            sound: t =>
              0.35 *
              Math.min(1, t / 0.004) *
              Math.min(1, Math.max(0, (0.26 - t) / 0.006)) *
              [1, 2, 3].reduce(
                (sum, h) => sum + Math.sin(2 * Math.PI * hz * h * t) / h,
                0,
              ),
            seconds: 0.26,
            plays: n => n % 16 === at[i],
          })),
        ),
      ),
    ).toBeNull()
  })

  it('takes a deep kick and not the snare in a broken beat', () => {
    const rand = rngFor(3)
    const kicks = (n: number) => [0, 3, 10].includes(n % 16)
    const drums = played(100, 0.3, 24, [
      { sound: FILTERED, seconds: 0.25, plays: kicks },
      {
        sound: t => 0.9 * (rand() * 2 - 1) * Math.exp(-t * 25),
        seconds: 0.2,
        plays: n => n % 8 === 4,
      },
    ])
    const pad = [220, 277.2, 329.6]
    const found = placed(
      hear(
        drums.map((v, i) =>
          pad.reduce(
            (sum, hz) =>
              sum + 0.12 * Math.sin((2 * Math.PI * hz * i) / EAR_RATE),
            v,
          ),
        ),
      )!,
      100,
      0.3,
    )
    expect(found.steps).toEqual(stepsWhere(24, kicks))
  })

  it('places a kick that changes from bar to bar over a walking bass', () => {
    const kicks = (n: number) => [0, 3, 8, 11, 16, 22, 26].includes(n % 32)
    const found = placed(
      hear(
        played(120, 0.37, 24, [
          { sound: KICK, seconds: 0.25, plays: kicks },
          {
            sound: pluck(0.2),
            seconds: 0.27,
            plays: n => [0, 3, 6, 8, 11, 14].includes(n % 16),
          },
        ]),
      )!,
      120,
      0.37,
    )
    expect(found.steps).toEqual(stepsWhere(24, kicks))
    expect(found.late).toBeLessThan(0.006)
  })

  it('keeps the kicks a filter has taken the attack off', () => {
    const filtered = (n: number) => n >= 16 * BAR && n < 22 * BAR
    const kicks = (n: number) => n % 4 === 0
    const found = placed(
      hear(
        played(128, 0.2, 32, [
          { sound: KICK, seconds: 0.25, plays: n => kicks(n) && !filtered(n) },
          {
            sound: FILTERED,
            seconds: 0.25,
            plays: n => kicks(n) && filtered(n),
          },
        ]),
      )!,
      128,
      0.2,
    )
    expect(found.steps).toEqual(stepsWhere(32, kicks))
  })

  // The kicks a score plays, in seconds from the start of the song.
  const times = (found: NonNullable<ReturnType<typeof hear>>): number[] => {
    const inside = (t: number) =>
      found.stretches?.some(s => t >= s.from && t < s.to) ?? false
    return [
      ...found.kick
        .map(
          k =>
            found.start! + (k * 15) / found.bpm + (found.swing?.[k % 4] ?? 0),
        )
        .filter(t => !inside(t)),
      ...(found.stretches ?? []).flatMap(({ from, to, score }) =>
        times(score).filter(t => t >= from && t < to),
      ),
    ].toSorted((a, b) => a - b)
  }
  // The share of `kicks` that are played on time, and how many others are.
  const against = (kicks: readonly number[], struck: readonly number[]) => ({
    found:
      kicks.filter(k => struck.some(t => Math.abs(t - k) < 0.012)).length /
      kicks.length,
    wrong: struck.filter(t => !kicks.some(k => Math.abs(t - k) < 0.05)).length,
  })
  const snare = () => {
    const rand = rngFor(3)
    return (t: number) =>
      (rand() * 2 - 1) * 0.7 * Math.exp(-t * 22) +
      0.25 * Math.exp(-t * 20) * Math.sin(2 * Math.PI * 190 * t)
  }

  it('places the kicks of a swung beat where they play', () => {
    const late = 0.034
    const step = 15 / 100
    const plays = [0, 3, 7, 10]
    const straight = played(100, 0.3, 24, [
      { sound: KICK, seconds: 0.25, plays: n => [0, 10].includes(n % 16) },
      { sound: snare(), seconds: 0.2, plays: n => n % 8 === 4 },
    ])
    const swung = played(100, 0.3 + late, 24, [
      { sound: KICK, seconds: 0.25, plays: n => [3, 7].includes(n % 16) },
    ])
    straight.forEach((v, i) => {
      straight[i] = v + (swung[i] ?? 0)
    })
    const found = hear(straight)!
    const kicks = stepsWhere(24, n => plays.includes(n % 16)).map(
      n => 0.3 + n * step + (n % 2 === 1 ? late : 0),
    )
    expect(found.swing).toBeDefined()
    expect(against(kicks, times(found))).toEqual({ found: 1, wrong: 0 })
  })

  it('finds a broken beat whose likeliest tempo is not its own', () => {
    const kicks = (n: number) => [0, 10].includes(n % 16)
    const found = hear(
      played(174, 0.3, 48, [
        { sound: KICK, seconds: 0.25, plays: kicks },
        { sound: snare(), seconds: 0.2, plays: n => n % 8 === 4 },
        {
          sound: t =>
            0.1 * Math.sin(2 * Math.PI * 8000 * t) * Math.exp(-t * 80),
          seconds: 0.05,
          plays: n => n % 2 === 0,
        },
      ]),
    )!
    const at = stepsWhere(48, kicks).map(n => 0.3 + (n * 15) / 174)
    expect(against(at, times(found))).toEqual({ found: 1, wrong: 0 })
  })

  it('follows a song that changes its tempo, each part on its own beat', () => {
    const kicks = (n: number) => n % 4 === 0
    const part = (bpm: number, bars: number) =>
      played(bpm, 0, bars, [
        { sound: KICK, seconds: 0.25, plays: kicks },
        { sound: snare(), seconds: 0.2, plays: n => n % 8 === 4 },
      ])
    const first = part(126, 24)
    const second = part(133, 16)
    const joined = new Float32Array(first.length + second.length)
    joined.set(first)
    joined.set(second, first.length)
    const turn = first.length / EAR_RATE
    const at = [
      ...stepsWhere(24, kicks).map(n => (n * 15) / 126),
      ...stepsWhere(16, kicks).map(n => turn + (n * 15) / 133),
    ]
    const found = hear(joined)!
    expect(found.stretches).toHaveLength(1)
    const { from, to } = found.stretches![0]!
    const ofSong = times({ ...found, stretches: undefined })
    expect(ofSong.filter(t => t >= from && t < to)).toEqual([])
    expect(to).toBeGreaterThan(joined.length / EAR_RATE)
    const { found: share, wrong } = against(at, times(found))
    expect(share).toBeGreaterThan(0.95)
    expect(wrong).toBeLessThan(3)
  })

  it('rests in a break where a bassline plays', () => {
    const rests = (n: number) => n >= 16 * BAR && n < 28 * BAR
    const kicks = (n: number) => n % 4 === 0 && !rests(n)
    const found = hear(
      played(126, 0.3, 44, [
        { sound: KICK, seconds: 0.25, plays: kicks },
        { sound: pluck(0.4), seconds: 0.22, plays: n => n % 4 === 2 },
      ]),
    )!
    const { wrong } = against(
      stepsWhere(44, kicks).map(n => 0.3 + (n * 15) / 126),
      times(found),
    )
    expect(found.stretches).toBeUndefined()
    expect(wrong).toBe(0)
  })
})
