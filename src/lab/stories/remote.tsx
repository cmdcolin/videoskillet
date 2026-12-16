import styles from '../lab.module.css'
import { PhotoDevice } from '../PhotoDevice'
import { REMOTE_KEYS, REMOTE_SIZE } from '../photos/layouts'
import remote from '../photos/remote.webp?url'

import type { Transport } from '../deck'
import type { Box, Hotspot } from '../PhotoDevice'

const HELP =
  'The remote. The digits, channel and volume keys work as labelled. F. BACK returns to the previous channel and MENU turns captions on and off. ENTER or SELECT tunes a typed channel at once, and SOURCE INDEX steps the set\u2019s input through the station, your file and the camera. Play, stop, pause, rewind and fast forward drive the VCR on channel 3, and ADJUST trims its tracking. SETUP opens the VCR\u2019s clock menu, and record ejects the tape, because a rental tape has its record tab broken off.'

const DIGITS: readonly (readonly [number, Box])[] = [
  [0, REMOTE_KEYS.d0],
  [1, REMOTE_KEYS.d1],
  [2, REMOTE_KEYS.d2],
  [3, REMOTE_KEYS.d3],
  [4, REMOTE_KEYS.d4],
  [5, REMOTE_KEYS.d5],
  [6, REMOTE_KEYS.d6],
  [7, REMOTE_KEYS.d7],
  [8, REMOTE_KEYS.d8],
  [9, REMOTE_KEYS.d9],
]

export function Remote({
  live,
  muted,
  captioned,
  transport,
  onPower,
  onMute,
  onCaptions,
  onPrevious,
  onDigit,
  onEnter,
  onSource,
  onSetup,
  onRecord,
  onChannel,
  onVolume,
  onTransport,
  onTracking,
}: {
  live: boolean
  muted: boolean
  captioned: boolean
  transport: Transport
  onPower: () => void
  onMute: () => void
  onCaptions: () => void
  onPrevious: () => void
  onDigit: (digit: number) => void
  onEnter: () => void
  onSource: () => void
  onSetup: () => void
  onRecord: () => void
  onChannel: (step: number) => void
  onVolume: (step: number) => void
  onTransport: (next: Transport) => void
  onTracking: (step: number) => void
}) {
  const hotspots: readonly Hotspot[] = [
    { label: 'Power', box: REMOTE_KEYS.power, onPress: onPower },
    { label: 'Mute', box: REMOTE_KEYS.mute, pressed: muted, onPress: onMute },
    {
      label: 'Captions',
      box: REMOTE_KEYS.captions,
      pressed: captioned,
      onPress: onCaptions,
    },
    {
      label: 'Previous channel',
      box: REMOTE_KEYS.previous,
      onPress: onPrevious,
    },
    ...DIGITS.map(([digit, box]) => ({
      label: `${digit}`,
      box,
      onPress: () => onDigit(digit),
    })),
    {
      label: 'Channel down',
      box: REMOTE_KEYS.channelDown,
      onPress: () => onChannel(-1),
    },
    {
      label: 'Channel up',
      box: REMOTE_KEYS.channelUp,
      onPress: () => onChannel(1),
    },
    {
      label: 'Volume down',
      box: REMOTE_KEYS.volumeDown,
      onPress: () => onVolume(-1),
    },
    {
      label: 'Volume up',
      box: REMOTE_KEYS.volumeUp,
      onPress: () => onVolume(1),
    },
    {
      label: 'Enter',
      box: REMOTE_KEYS.enter,
      onPress: onEnter,
    },
    {
      label: 'Select',
      box: REMOTE_KEYS.select,
      onPress: onEnter,
    },
    {
      label: 'Source index',
      box: REMOTE_KEYS.source,
      onPress: onSource,
    },
    {
      label: 'Setup',
      box: REMOTE_KEYS.setup,
      onPress: onSetup,
    },
    {
      label: 'Record',
      box: REMOTE_KEYS.record,
      onPress: onRecord,
    },
    {
      label: 'Stop',
      box: REMOTE_KEYS.stop,
      pressed: live && transport === 'stop',
      onPress: () => onTransport('stop'),
    },
    {
      label: 'Play',
      box: REMOTE_KEYS.play,
      pressed: live && transport === 'play',
      onPress: () => onTransport('play'),
    },
    {
      label: 'Pause',
      box: REMOTE_KEYS.pause,
      pressed: live && transport === 'pause',
      onPress: () => onTransport('pause'),
    },
    {
      label: 'Rewind',
      box: REMOTE_KEYS.rewind,
      pressed: live && transport === 'rew',
      onPress: () => onTransport('rew'),
    },
    {
      label: 'Fast forward',
      box: REMOTE_KEYS.fastForward,
      pressed: live && transport === 'ff',
      onPress: () => onTransport('ff'),
    },
    {
      label: 'Tracking down',
      box: REMOTE_KEYS.trackingDown,
      onPress: () => onTracking(-1),
    },
    {
      label: 'Tracking up',
      box: REMOTE_KEYS.trackingUp,
      onPress: () => onTracking(1),
    },
  ]
  return (
    <PhotoDevice
      src={remote}
      size={REMOTE_SIZE}
      hotspots={hotspots}
      className={styles.remoteBody}
      help={HELP}
      helpLabel="What is the remote?"
    />
  )
}
