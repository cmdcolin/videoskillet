import { createContext, use, useMemo, useState } from 'react'

import { clipNames } from './shows'
import { CLIPS } from './stories/chromakeyClips'

import type { Picture } from './useLabEngine'

export type CutBy = 'person' | 'colour'

// What is on deck B. It belongs to the lab, not to an experiment: the chroma
// key puts the dancer there, and she stays on deck B while the reader feeds
// her back through a camera loop on the next page.
export type DeckBSpec =
  | { kind: 'clip'; clip: number }
  | { kind: 'file'; url: string; cut: CutBy }
  | { kind: 'camera'; stream: MediaStream; cut: CutBy }
  | { kind: 'station'; channel: number; take: number }
  | { kind: 'picture'; picture: Picture }

export type Cutout = 'loading' | 'ready' | 'failed'

export interface DeckB {
  spec: DeckBSpec | null
  set: (spec: DeckBSpec | null) => void
  video: HTMLVideoElement | null
  cutout: Cutout
}

export const DeckBContext = createContext<DeckB>({
  spec: null,
  set: () => {},
  video: null,
  cutout: 'loading',
})

export const useDeckB = () => use(DeckBContext)

export const deckBName = (spec: DeckBSpec | null): string | null => {
  if (spec === null) return null
  if (spec.kind === 'clip') return CLIPS[spec.clip]?.label ?? 'clip'
  if (spec.kind === 'file') return 'your file'
  if (spec.kind === 'camera') return 'your camera'
  if (spec.kind === 'picture') return 'your picture'
  const names = clipNames(spec.channel)
  return names[spec.take % Math.max(names.length, 1)] ?? 'a station'
}

// Puts the reader's own camera on deck B.
export const cameraOnB = (
  { set }: DeckB,
  cut: CutBy,
  warn: (warning: string) => void,
) => {
  if (!window.isSecureContext) {
    warn('This page needs a secure connection to use a camera.')
    return
  }
  navigator.mediaDevices.getUserMedia({ video: true }).then(
    stream => set({ kind: 'camera', stream, cut }),
    () =>
      warn(
        'The camera did not open. Allow this page to use a camera and pick Camera again.',
      ),
  )
}

export function useDeckBState(start: () => DeckBSpec | null = () => null) {
  const [spec, set] = useState<DeckBSpec | null>(start)
  const [video, setVideo] = useState<HTMLVideoElement | null>(null)
  const [cutout, setCutout] = useState<Cutout>('loading')
  const deck = useMemo<DeckB>(
    () => ({ spec, set, video, cutout }),
    [spec, video, cutout],
  )
  return { deck, setVideo, setCutout }
}
