import { isPhone } from '../../src/ui/phone'
import { showPhoneNotes } from '../../src/ui/phoneNotice'

// A phone opens the gallery in the camera. The signed-in home borrows these
// same cards, so its gallery follows.
if (isPhone()) {
  // landingHead.js sets this before the first paint. Setting it again covers a
  // browser whose layout width had not settled by then.
  document.documentElement.classList.add('phone')
  for (const link of document.querySelectorAll<HTMLAnchorElement>(
    'a[data-cam]',
  ))
    if (link.dataset.cam !== undefined) link.href = link.dataset.cam
}

showPhoneNotes()
