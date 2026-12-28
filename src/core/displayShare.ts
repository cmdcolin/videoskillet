// Not in TypeScript's DOM library: only Chrome and Edge have it.
type FocusController = {
  setFocusBehavior?: (behavior: 'no-focus-change') => void
}
declare const CaptureController: (new () => FocusController) | undefined

// Asks for a screen share and keeps this page in front afterwards. Chrome
// otherwise switches to the tab or window that was picked. The behaviour is set
// before the picker opens, because a browser ignores it once the share has
// settled.
//
// The function is async, so a browser without `getDisplayMedia` rejects into
// the caller's error path. It still calls `getDisplayMedia` synchronously,
// inside the click that the browser's picker needs.
export const askForShare = async (
  options: DisplayMediaStreamOptions,
): Promise<MediaStream> => {
  const controller =
    typeof CaptureController === 'undefined'
      ? undefined
      : new CaptureController()
  controller?.setFocusBehavior?.('no-focus-change')
  return navigator.mediaDevices.getDisplayMedia(
    controller === undefined
      ? options
      : ({ ...options, controller } as DisplayMediaStreamOptions),
  )
}
