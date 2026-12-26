import { reportError } from './errorLog'

// Puts a picture on a slot, and something else there when the copy throws. A
// bitmap made before a device loss can refuse to copy once the GPU process has
// been rebuilt ("Failed to copy content from external image", seen on Adreno
// 6xx). Bars go through the same copy, so on a driver that refuses both, static
// (which copies nothing) is the last fallback. Returns what was thrown, or null.
export const putPicture = (
  picture: () => void,
  bars: () => void,
  snow: () => void,
): unknown => {
  try {
    picture()
    return null
  } catch (e) {
    reportError('gpu', `copying a picture failed: ${String(e)}`, false)
    try {
      bars()
    } catch {
      snow()
    }
    return e
  }
}
