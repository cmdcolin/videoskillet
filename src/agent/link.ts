// What a board link asked for and did not get. The parser drops anything it
// cannot place, which is right for a link that has outlived a control and
// leaves the script that just wrote one with a board it did not ask for.

import { SOURCE_B_MODES, SOURCE_MODES } from '../sources/modes'
import { PRESETS, PRESET_BY_NAME, presetLabel } from '../ui/presets'
import { parseSessionParams } from '../ui/urlParams'
import { finder, nearest } from './find'
import { checkRoutes, checkSet, hears } from './verbs'

import type { PresetDef } from '../ui/presets'

export const LINK_PARAMS: readonly string[] =
  'p set preset mod labmod labmissed src srcb iurl iurlb vurl vurlb yt ytb text textb crawl crawlb boil boilb garble garbleb caption speeda speedb reverb dry cuea cueb debug surprise seed snow dbg'.split(
    ' ',
  )

export const searchPresets = finder(PRESETS, p => ({
  key: p.name,
  label: presetLabel(p),
  group: p.group,
  prose: p.blurb,
}))

const PRESET_NAMES = PRESETS.map(p => ({
  name: p.name,
  label: presetLabel(p),
}))

const namesOf = (presets: readonly PresetDef[]) => presets.map(p => p.name)

const near = (names: readonly string[]) =>
  names.length === 0 ? '' : ` Nearest: ${names.join(', ')}.`

const sourceProblem = (
  key: string,
  asked: string | null,
  read: string | null,
  modes: readonly string[],
  home: string,
): string[] =>
  asked === null || read !== null || asked === home
    ? []
    : modes.includes(asked)
      ? [`A link cannot open ${key}=${asked}: it needs a hand on the picker.`]
      : [
          `No source "${asked}".${near(
            nearest(
              asked,
              modes.map(name => ({ name })),
            ),
          )}`,
        ]

const setPatch = (raw: string) =>
  Object.fromEntries(
    raw
      .split(',')
      .filter(pair => pair !== '')
      .map(pair => {
        const [key = '', value = ''] = pair.split(':')
        const n = Number(value)
        return [key, value === '' || Number.isNaN(n) ? value : n]
      }),
  )

const BAY = 8

const modProblems = (raw: string): string[] => {
  const entries = raw.split(',').filter(e => e !== '')
  return [
    ...entries.flatMap(entry => {
      const [target = '', source = '', rate, depth] = entry.split(':')
      // A wire onto another routing's knob, which only the panel writes.
      if (target.startsWith('bay')) return []
      if (rate === undefined || depth === undefined)
        return [`mod "${entry}" takes target:source:rateHz:depth.`]
      return checkRoutes({
        [target]: { source, rateHz: Number(rate), depth: Number(depth) },
      }).problems
    }),
    ...(entries.length > BAY
      ? [`The bay holds ${BAY} routings, so the rest were left out.`]
      : []),
  ]
}

export function linkProblems(query: string, soundOn: boolean): string[] {
  const q = new URLSearchParams(query)
  const session = parseSessionParams(query)
  const keys = [...q.keys()]
  const strangers = keys.filter(k => !LINK_PARAMS.includes(k))
  const preset = q.get('preset')
  const known = keys.length > strangers.length
  return [
    ...(known
      ? strangers.map(
          k =>
            `No link parameter "${k}".${near(
              nearest(
                k,
                LINK_PARAMS.map(name => ({ name })),
              ),
            )}`,
        )
      : [
          'That names no preset, control or source, so the board went to stock. A link reads "preset=vhs&set=noiseIre:9".',
        ]),
    ...(preset === null || PRESET_BY_NAME.has(preset)
      ? []
      : [
          `No preset "${preset}", so the board started from stock.${near([
            ...new Set([
              ...nearest(preset, PRESET_NAMES),
              ...namesOf(searchPresets(preset, 3)),
            ]),
          ])}`,
        ]),
    ...(session.damaged ? ['The packed p= part is damaged.'] : []),
    ...checkSet(setPatch(q.get('set') ?? '')).problems,
    ...modProblems(q.get('mod') ?? ''),
    ...sourceProblem('src', q.get('src'), session.src, SOURCE_MODES, 'bars'),
    ...sourceProblem(
      'srcb',
      q.get('srcb'),
      session.srcb,
      SOURCE_B_MODES,
      'bars',
    ),
    ...(!soundOn && session.mod?.some(r => hears(r.source)) === true
      ? [NO_SOUND]
      : []),
  ]
}

export const NO_SOUND =
  'No sound is feeding the picture, so routings on hit, level and climb rest until some is.'

export interface FoundPreset {
  name: string
  label: string
  group: string
  says: string
  link: string
}

export const findPresets = (query: string, limit: number): FoundPreset[] =>
  searchPresets(query, limit).map(p => ({
    name: p.name,
    label: presetLabel(p),
    group: p.group,
    says: p.blurb,
    link: `#preset=${p.name}`,
  }))
