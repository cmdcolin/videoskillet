import { numberCodec, pointCodec } from './hashParams'

import type { Settings } from './bender'
import type { Codec } from './hashParams'
import type { PicturePedal } from './picturePedals'
import type { PadPoint } from './XYPad'

// The kit's clock, which the throws keep time by. Each row of the beat is a bar
// of sixteenths, with the first in the highest bit.
const KIT = { drumBpm: 126 }

const BEAT = {
  drumKick: 0b1000_1000_1000_1000,
  drumHat: 0b0010_0010_0010_0010,
  drumClap: 0b0000_1000_0000_1000,
}

export const homeOf = ({ start: [x, y] }: PicturePedal): PadPoint => ({ x, y })

export type Pads = Readonly<Record<string, PadPoint>>

export const padOf = (pads: Pads, pedal: PicturePedal) =>
  pads[pedal.id] ?? homeOf(pedal)

export const SHARE = numberCodec(0, 1)

export const AT = pointCodec(SHARE, SHARE)

// What an experiment puts the picture through. With `loop` one frame goes round
// on a tape and through the pedals again on every lap.
export interface PictureBoardSpec {
  id: string
  pedals: readonly PicturePedal[]
  // bender's settings under those of the pedals.
  under: Settings
  loop: boolean
}

export const pictureBoard = ({ id, pedals, under, loop }: PictureBoardSpec) => {
  const named = new Map(pedals.map(pedal => [pedal.id, pedal]))
  // The pedals that are on, in the order they went on: `on=boing,comb`. A link
  // that names a pedal the page no longer has opens the others.
  const onCodec: Codec<readonly string[]> = {
    read: text => [...new Set(text.split(','))].filter(p => named.has(p)),
    write: on => on.join(','),
  }
  // Where each pad stands that is off its start:
  // `pads=boing:0.2,0.4;comb:0.5,1`.
  const padsCodec: Codec<Pads> = {
    read: text =>
      Object.fromEntries(
        text.split(';').flatMap(pair => {
          const [pedal = '', at = ''] = pair.split(':')
          const point = AT.read(at)
          return point !== null && named.has(pedal) ? [[pedal, point]] : []
        }),
      ),
    write: pads =>
      pedals
        .flatMap(pedal => {
          const at = AT.write(padOf(pads, pedal))
          return at === AT.write(homeOf(pedal)) ? [] : [`${pedal.id}:${at}`]
        })
        .join(';'),
  }
  return {
    id,
    pedals,
    loop,
    onCodec,
    padsCodec,
    firstOn: [pedals[0]!.id],
    pedalNamed: (name: string) => {
      const pedal = named.get(name)
      if (pedal === undefined)
        throw new Error(
          `No pedal "${name}": pedals are ${[...named.keys()].join(', ')}`,
        )
      return pedal
    },
    settings: (on: readonly string[], pads: Pads, beat: boolean): Settings => ({
      ...under,
      ...KIT,
      ...(beat ? BEAT : {}),
      ...Object.fromEntries(
        pedals
          .filter(pedal => on.includes(pedal.id))
          .flatMap(pedal => {
            const { x, y } = padOf(pads, pedal)
            return Object.entries(pedal.patch(x, y))
          }),
      ),
    }),
  }
}
