import styles from '../lab.module.css'
import { PhotoDevice } from '../PhotoDevice'
import { VCR_KEYS, VCR_SIZE } from '../photos/layouts'
import vcr from '../photos/vcr.webp?url'

import type { Transport } from '../deck'
import type { Hotspot } from '../PhotoDevice'

const HELP =
  'A VCR playing a tape on channel 3. Rewind, play and fast forward are the keys at the right, and the channel keys trim the tracking. VCR/TV tunes the set to it.'

export function Deck({
  transport,
  press,
  nudge,
  live,
  onTune,
}: {
  transport: Transport
  press: (next: Transport) => void
  nudge: (step: number) => void
  live: boolean
  onTune: () => void
}) {
  const hotspots: readonly Hotspot[] = [
    {
      label: 'Rewind',
      box: VCR_KEYS.rewind,
      pressed: live && transport === 'rew',
      onPress: () => press('rew'),
    },
    {
      label: 'Play',
      box: VCR_KEYS.play,
      pressed: live && transport === 'play',
      onPress: () => press('play'),
    },
    {
      label: 'Fast forward',
      box: VCR_KEYS.fastForward,
      pressed: live && transport === 'ff',
      onPress: () => press('ff'),
    },
    {
      label: 'Tracking down',
      box: VCR_KEYS.trackingDown,
      onPress: () => nudge(-1),
    },
    {
      label: 'Tracking up',
      box: VCR_KEYS.trackingUp,
      onPress: () => nudge(1),
    },
    {
      label: 'VCR/TV',
      box: VCR_KEYS.watch,
      pressed: live,
      onPress: onTune,
    },
  ]
  return (
    <PhotoDevice
      src={vcr}
      size={VCR_SIZE}
      hotspots={hotspots}
      className={styles.vcrBox}
      help={HELP}
    />
  )
}
