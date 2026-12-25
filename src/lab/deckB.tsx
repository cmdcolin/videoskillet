import { createContext, use, useEffect, useMemo, useState } from 'react'

import {
  SUFFIX,
  useForeground,
  usePictureOnB,
  useSecondPicture,
} from './broadcast'
import { cutOutPerson } from './cutout'
import { ClipCredit } from './footage'
import { clipNames } from './shows'
import { CLIPS, LAB_URL } from './stories/chromakeyClips'
import { Credit } from './stories/photoCredits'

import type { Engine } from '../core/gpu/pipeline'
import type { Cutter } from './cutout'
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

function Foreground({
  engine,
  from,
  cutter,
  onVideo,
}: {
  engine: Engine
  from: string | MediaStream
  cutter: Cutter | null
  onVideo: (video: HTMLVideoElement | null) => void
}) {
  const video = useForeground(engine, from, cutter)
  useEffect(() => {
    onVideo(video)
    return () => onVideo(null)
  }, [video, onVideo])
  return null
}

function Station({
  engine,
  channel,
  take,
}: {
  engine: Engine
  channel: number
  take: number
}) {
  useSecondPicture(engine, channel, take)
  return <ClipCredit channel={channel} take={take} />
}

function OnB({ engine, picture }: { engine: Engine; picture: Picture }) {
  usePictureOnB(engine, picture)
  return null
}

const personCutter =
  (onCutout: (cutout: Cutout) => void): Cutter =>
  (video, onFrame, onFail) => {
    let told = false
    onCutout('loading')
    return cutOutPerson(
      video,
      canvas => {
        if (!told) onCutout('ready')
        told = true
        onFrame(canvas)
      },
      () => {
        onCutout('failed')
        onFail()
      },
    ).catch((e: unknown) => {
      onCutout('failed')
      throw e
    })
  }

// Plays whatever deck B holds, for as long as it holds it.
export function DeckBSource({
  engine,
  spec,
  onVideo,
  onCutout,
}: {
  engine: Engine
  spec: DeckBSpec | null
  onVideo: (video: HTMLVideoElement | null) => void
  onCutout: (cutout: Cutout) => void
}) {
  const own = spec?.kind === 'file' || spec?.kind === 'camera' ? spec : null
  const cutter = useMemo(
    () => (own?.cut === 'person' ? personCutter(onCutout) : null),
    [own?.cut, onCutout],
  )

  // The camera and the file live as long as deck B holds them, whatever cut
  // the reader picks for them.
  const stream = spec?.kind === 'camera' ? spec.stream : null
  const url = spec?.kind === 'file' ? spec.url : null
  useEffect(() => () => stream?.getTracks().forEach(t => t.stop()), [stream])
  useEffect(
    () => () => {
      if (url !== null) URL.revokeObjectURL(url)
    },
    [url],
  )

  if (spec === null) return null
  switch (spec.kind) {
    case 'clip': {
      const clip = CLIPS[spec.clip] ?? CLIPS[0]
      return (
        <>
          <Foreground
            engine={engine}
            from={`${LAB_URL}/${clip.file}${SUFFIX}`}
            cutter={null}
            onVideo={onVideo}
          />
          <Credit>
            {clip.credit.what}{' '}
            <a href={clip.credit.href}>{clip.credit.title}</a> by{' '}
            {clip.credit.by},{' '}
            <a href={clip.credit.licenceHref}>{clip.credit.licence}</a>, cut out
            with a matting model and set against a lit green backing.
          </Credit>
        </>
      )
    }
    case 'file':
      return (
        <Foreground
          engine={engine}
          from={spec.url}
          cutter={cutter}
          onVideo={onVideo}
        />
      )
    case 'camera':
      return (
        <Foreground
          engine={engine}
          from={spec.stream}
          cutter={cutter}
          onVideo={onVideo}
        />
      )
    case 'station':
      return <Station engine={engine} channel={spec.channel} take={spec.take} />
    case 'picture':
      return <OnB engine={engine} picture={spec.picture} />
  }
}
