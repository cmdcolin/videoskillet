// Runs in <head>, so the classes landing.css reads are on the page before it is
// first drawn.
{
  const root = document.documentElement

  // `showsDesktopSite` in src/ui/phone.ts, which an inline script cannot import.
  const shortSide = Math.min(screen.width, screen.height)
  const across = matchMedia('(orientation: portrait)').matches
    ? shortSide
    : Math.max(screen.width, screen.height)
  if (
    matchMedia('(pointer: coarse)').matches &&
    shortSide <= 560 &&
    root.clientWidth / across > 2.1
  ) {
    root.classList.add('phone')
  }

  // `navigator.gpu` says the browser has the API, and `requestAdapter()` says
  // whether there is a GPU it will hand over, which a blocklisted driver does
  // not. An adapter is not a device, so this leaves nothing for the app's own
  // session to trip on (docs/adr/0004).
  const noGpu = () => root.classList.add('nogpu')
  if (navigator.gpu === undefined) {
    noGpu()
  } else {
    navigator.gpu
      .requestAdapter()
      .then(adapter => {
        if (adapter === null) {
          noGpu()
        }
      })
      .catch(noGpu)
  }
}
