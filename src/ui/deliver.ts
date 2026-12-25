import { save } from './download'

// The last thing the shutter made, held until the next one replaces it.
export interface Shot {
  blob: Blob
  name: string
  url: string
  video: boolean
  // Saved or shared from the thumbnail at least once.
  saved: boolean
}

const isAbort = (e: unknown) =>
  e instanceof DOMException && e.name === 'AbortError'

// A share sheet that is already open turns a second share away.
const isBusy = (e: unknown) =>
  e instanceof DOMException && e.name === 'InvalidStateError'

type Made = Pick<Shot, 'blob' | 'name'>

const fileOf = ({ blob, name }: Made) =>
  new File([blob], name, { type: blob.type })

// Whether this browser's share sheet takes the shot.
export const canShare = (shot: Made) =>
  'canShare' in navigator && navigator.canShare({ files: [fileOf(shot)] })

// A phone saves to its photo library through the share sheet; anything without
// one downloads the file. Resolves true when the shot went somewhere.
export async function deliver(shot: Made): Promise<boolean> {
  if (canShare(shot)) {
    try {
      await navigator.share({ files: [fileOf(shot)] })
      return true
    } catch (e) {
      if (isAbort(e) || isBusy(e)) return false
    }
  }
  save(shot.blob, shot.name)
  return true
}

// A link goes out through the share sheet, or onto the clipboard where there is
// none. Resolves to a word for the picture, or '' when the sheet was closed.
export async function shareLink(url: string, title: string): Promise<string> {
  if ('share' in navigator) {
    try {
      await navigator.share({ url, title })
      return ''
    } catch (e) {
      if (isAbort(e)) return ''
    }
  }
  return copyLink(url)
}

export async function copyLink(url: string): Promise<string> {
  try {
    await navigator.clipboard.writeText(url)
    return 'link copied'
  } catch {
    return 'could not copy the link'
  }
}
