// A touch screen too small for the instrument's sidebar, at the two sizes
// app.module.css restacks the instrument at. landing.css and landing.js carry
// the same query, because neither can import it.
export const PHONE =
  '(pointer: coarse) and (orientation: portrait) and (max-width: 900px), (pointer: coarse) and (orientation: landscape) and (max-height: 560px)'

export const cameraLink = (query: string, name: string) =>
  `/cam/#${query}&name=${encodeURIComponent(name)}`

const shortSide = () => Math.min(screen.width, screen.height)

const screenAcross = () =>
  matchMedia('(orientation: portrait)').matches
    ? shortSide()
    : Math.max(screen.width, screen.height)

// How many layout pixels the page draws for each pixel of the screen. A phone
// browser showing the desktop site ignores the viewport tag and lays the page
// out 980 to 1024 pixels wide, so it shrinks the page by more than two. Chrome's
// page zoom bottoms out at 50%, which doubles the layout width and no more, so
// the margin above 2 keeps a zoomed-out phone from counting.
export const layoutShrink = () =>
  document.documentElement.clientWidth / screenAcross()

export const showsDesktopSite = () =>
  matchMedia('(pointer: coarse)').matches &&
  shortSide() <= 560 &&
  layoutShrink() > 2.1

// A phone showing the desktop site falls outside PHONE in portrait, and is still
// a phone.
export const isPhone = () => matchMedia(PHONE).matches || showsDesktopSite()

// Every iPhone browser showing the desktop site says it is a Mac, and only its
// touch points give it away.
const onIphone = () =>
  /iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)

export const desktopSiteSwitch = () =>
  onIphone()
    ? 'Choose Request Mobile Website in the browser’s page menu.'
    : 'Turn off Desktop site in the browser’s menu.'
