import { useEffect } from 'react'

import { useBroadcast } from './broadcast'
import { showOn } from './shows'
import { Credit } from './stories/photoCredits'

import type { Picture } from './useLabEngine'

const LICENCES: Readonly<Record<string, string>> = {
  'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0',
  'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0',
}

// Plays the chosen station on the set and credits the clip that is on it.
// `take` counts through the station's clips.
export function Footage({
  channel,
  take,
  showPicture,
  onLoading,
}: {
  channel: number
  take: number
  showPicture: (picture: Picture) => void
  onLoading: (loading: boolean) => void
}) {
  const shown = useBroadcast(channel, take, showPicture)
  const loading = shown?.channel !== channel || shown.take !== take
  useEffect(() => {
    onLoading(loading)
    return () => onLoading(false)
  }, [loading, onLoading])
  return shown === null ? null : <ClipCredit {...shown} />
}

export function ClipCredit({
  channel,
  take,
}: {
  channel: number
  take: number
}) {
  const show = showOn(channel, take)
  const url = LICENCES[show?.licence ?? '']
  return show === undefined ? null : (
    <Credit>
      Clip: <a href={show.url}>{show.title}</a>
      {show.creator === 'Unknown' ? '' : ` by ${show.creator}`},{' '}
      {url === undefined ? show.licence : <a href={url}>{show.licence}</a>}
    </Credit>
  )
}
