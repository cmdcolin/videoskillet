import { save } from '../ui/download'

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

// A phone saves to its photo library through the share sheet; anything without
// one downloads the file. Resolves true when the shot went somewhere.
export async function deliver(shot: Shot): Promise<boolean> {
  const file = new File([shot.blob], shot.name, { type: shot.blob.type })
  if ('canShare' in navigator && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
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
  try {
    await navigator.clipboard.writeText(url)
    return 'link copied'
  } catch {
    return 'could not copy the link'
  }
}
