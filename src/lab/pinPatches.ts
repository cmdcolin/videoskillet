// The pin matrix's patches: boards of pins that go in together, each named as
// source-knob pairs. The first is the board the pin matrix opens on. A patch
// with the kick in it follows the beat, so it wants a sound playing.

export interface PinPatch {
  slug: string
  name: string
  pins: readonly string[]
}

export const PIN_PATCHES: readonly PinPatch[] = [
  {
    slug: 'drift',
    name: 'Drift',
    pins: ['walk-camera', 'chaos-turn', 'env-gain'],
  },
  {
    slug: 'strobe',
    name: 'Strobe',
    pins: ['kick-cable', 'kick-punch', 'walk-camera'],
  },
  {
    slug: 'acid',
    name: 'Acid',
    pins: ['kick-colour', 'hold-tint', 'chaos-zoom', 'walk-camera'],
  },
  {
    slug: 'negative',
    name: 'Negative',
    pins: ['hold-negative', 'kick-zoom', 'chaos-turn'],
  },
  {
    slug: 'ghosts',
    name: 'Ghosts',
    pins: ['kick-ghost', 'walk-zoom', 'chaos-turn'],
  },
  {
    slug: 'tearing',
    name: 'Tearing',
    pins: ['kick-tear', 'hold-line', 'walk-camera'],
  },
  {
    slug: 'melt',
    name: 'Melt',
    pins: ['hold-tint', 'kick-sag', 'walk-zoom'],
  },
  {
    slug: 'scrambled',
    name: 'Scrambled',
    pins: ['kick-scramble', 'hold-negative', 'walk-turn'],
  },
  {
    slug: 'overload',
    name: 'Overload',
    pins: [
      'kick-punch',
      'kick-colour',
      'kick-cable',
      'kick-tear',
      'hold-negative',
      'chaos-sag',
      'walk-camera',
      'env-gain',
    ],
  },
]

export const followsBeat = (patch: PinPatch) =>
  patch.pins.some(pin => pin.startsWith('kick-'))
