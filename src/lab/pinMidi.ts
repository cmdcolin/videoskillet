// What a MIDI message does on the pin matrix. Pads from C2 (note 36) toggle
// the board's cells in reading order, a row of knobs at a time: across the
// sources, then down to the next knob. The first five controllers (CC 0 to 4)
// are the front row on a MIDI Fighter Twister or a nanoKONTROL, and set the
// four rates and the depth.

export const FIRST_NOTE = 36
export const RATE_CCS: readonly number[] = [0, 1, 2, 3]
export const DEPTH_CC = 4

export type PinMidi =
  | { kind: 'toggle'; source: number; knob: number }
  | { kind: 'rate'; index: number; amount: number }
  | { kind: 'depth'; amount: number }

export function readPinMidi(
  data: ArrayLike<number>,
  sources: number,
  knobs: number,
): PinMidi | null {
  const status = (data[0] ?? 0) & 0xf0
  const a = data[1] ?? 0
  const b = data[2] ?? 0
  if (status === 0x90 && b > 0) {
    const at = a - FIRST_NOTE
    if (at < 0 || at >= sources * knobs) return null
    return {
      kind: 'toggle',
      source: at % sources,
      knob: Math.floor(at / sources),
    }
  }
  if (status === 0xb0) {
    const rate = RATE_CCS.indexOf(a)
    if (rate >= 0) return { kind: 'rate', index: rate, amount: b / 127 }
    if (a === DEPTH_CC) return { kind: 'depth', amount: b / 127 }
  }
  return null
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

// Note 36 is C2, as most pad controllers and DAWs name it.
export const noteName = (note: number) =>
  `${NAMES[note % 12]}${Math.floor(note / 12) - 1}`
