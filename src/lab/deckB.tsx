import { useEffect, useMemo } from 'react'

import {
  SUFFIX,
  useForeground,
  usePictureOnB,
  useSecondPicture,
} from './broadcast'
import { cutOutPerson } from './cutout'
import { ClipCredit } from './footage'
import { CLIPS, LAB_URL } from './stories/chromakeyClips'
import { Credit } from './stories/photoCredits'

import type { Engine } from '../core/gpu/pipeline'
import type { Cutter } from './cutout'
import type { Cutout, DeckBSpec } from './deck'
import type { Picture } from './useLabEngine'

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
            <a href={clip.credit.licenceHref}>{clip.credit.licence}</a>,{' '}
            {clip.credit.made}.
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
