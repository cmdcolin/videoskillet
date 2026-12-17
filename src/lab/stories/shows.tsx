import { ToggleButtonGroup } from '../../ui/LabDiagram'
import { useBroadcast } from '../broadcast'
import { slugCodec } from '../hashParams'
import { useHashState } from '../useHashState'

import type { Engine } from '../../core/gpu/pipeline'
import type { Picture } from '../useLabEngine'

// What a story can run its picture from. Each is a station of the lab's TV
// guide; every pick plays a random cut from that station.
const SHOWS = [
  { slug: 'fashion', name: 'Fashion', channel: 4 },
  { slug: 'psychedelic', name: 'Psychedelic', channel: 5 },
  { slug: 'fire', name: 'Fire and nature', channel: 6 },
] as const

// Runs the picture the reader chose on the engine and draws the row that
// chooses it. The pick is kept in the hash as `show`.
export function useShow(
  engine: Engine,
  showPicture: (picture: Picture) => void,
) {
  const [pick, setPick] = useHashState(
    'show',
    slugCodec(SHOWS.map(s => s.slug)),
    0,
  )
  useBroadcast(engine, SHOWS[pick]!.channel, showPicture)
  return (
    <ToggleButtonGroup
      label="Picture"
      options={SHOWS.map(s => s.name)}
      value={pick}
      onChange={setPick}
    />
  )
}
