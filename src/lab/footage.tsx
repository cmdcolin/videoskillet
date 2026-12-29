import { useEffect } from 'react'

import { useBroadcast } from './broadcast'
import { showOn } from './shows'
import { Credit } from './stories/photoCredits'

import type { Picture } from './useLabEngine'

const LICENCES: Readonly<Record<string, string>> = {
  'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0',
  'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0',
}

// The licence of a picture that asks for it to be named.
export function LicenceNote({ licence }: { licence: string }) {
  const url = LICENCES[licence]
  return url === undefined ? null : (
    <>
      , <a href={url}>{licence}</a>
    </>
  )
}

// Plays the chosen station on the set and credits the clip that is on it.
// `take` counts through the station's clips. `credited` is false while the
// reader's own picture is on screen in the station's place.
export function Footage({
  channel,
  take,
  showPicture,
  onLoading,
  credited = true,
}: {
  channel: number
  take: number
  showPicture: (picture: Picture) => void
  onLoading: (loading: boolean) => void
  credited?: boolean
}) {
  const shown = useBroadcast(channel, take, showPicture)
  const loading = shown?.channel !== channel || shown.take !== take
  useEffect(() => {
    onLoading(loading)
    return () => onLoading(false)
  }, [loading, onLoading])
  return shown === null || !credited ? null : <ClipCredit {...shown} />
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
