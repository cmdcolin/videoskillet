import { CONTROL_KEYS, DEFAULT_CONTROLS } from '../core/controls'
import { CLIPS, LAB_URL } from './stories/chromakeyClips'
import guide from './tvGuide.json'

import type { Controls, ModSlot } from '../core/controls'
import type { DeckBSpec } from './deckB'
import type { PictureFrom } from './ownPicture'

const short = (v: number) => String(+v.toFixed(6))

// The modulation goes over as the engine holds it, and the app measures each
// depth against its own sliders (src/ui/labMod.ts reads it).
const labMod = (slots: readonly ModSlot[]) =>
  slots
    .map(s =>
      [
        s.id,
        s.target,
        s.source,
        short(s.rateHz),
        short(s.depth),
        short(s.min),
        short(s.max),
        ...(s.bay === undefined ? [] : [s.bay.slot, s.bay.field]),
      ].join(':'),
    )
    .join(',')

// What is on the lab's set besides the board and its modulation.
export interface OnSet {
  channel: number
  take: number
  // The picture an experiment brought to A in place of a station.
  backdrop: string | null
  own: PictureFrom
  deck: DeckBSpec | null
  beat: boolean
  // The words on line 21, which the character generator letters.
  caption: string
}

// Every browser plays the h264 cut, and the link may be opened in another one.
const SUFFIX = '.h264.mp4'

const cutOn = (channel: number, take: number) => {
  const cuts = guide.channels.find(c => c.number === channel)?.cuts ?? []
  const cut = cuts[take % cuts.length]
  return cut === undefined ? undefined : `${cut.base}${SUFFIX}`
}

// The app loads a clip or a still by its address. A beat, a camera and the
// reader's own file have no address the app can load, so `labmissed=` names
// them and the app says so (src/ui/labMod.ts).
const pictures = ({
  channel,
  take,
  backdrop,
  own,
  deck,
  beat,
  caption,
}: OnSet) => {
  const q = new URLSearchParams()
  const missed = beat ? ['beat'] : []
  if (own !== 'station') missed.push('a')
  else if (backdrop !== null) q.set('iurl', backdrop)
  else {
    const cut = cutOn(channel, take)
    if (cut !== undefined) q.set('vurl', cut)
  }
  if (deck === null) q.set('srcb', 'none')
  else if (deck.kind === 'clip') {
    const clip = CLIPS[deck.clip] ?? CLIPS[0]
    q.set('vurlb', `${LAB_URL}/${clip.file}${SUFFIX}`)
  } else if (deck.kind === 'station') {
    const cut = cutOn(deck.channel, deck.take)
    if (cut !== undefined) q.set('vurlb', cut)
  } else missed.push('b')
  if (caption !== '') q.set('caption', caption)
  if (missed.length > 0) q.set('labmissed', missed.join(','))
  return `&${q}`
}

export const appLink = (
  controls: Controls,
  base: string,
  slots: readonly ModSlot[] = [],
  set?: OnSet,
) => {
  const changed = CONTROL_KEYS.filter(
    key => controls[key] !== DEFAULT_CONTROLS[key],
  ).map(key => `${key}:${short(controls[key])}`)
  const motion = slots.length === 0 ? '' : `&labmod=${labMod(slots)}`
  const on = set === undefined ? '' : pictures(set)
  return new URL(`../app/#set=${changed.join(',')}${motion}${on}`, base).href
}
