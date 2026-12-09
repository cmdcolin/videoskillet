import { isPhone } from '../../src/ui/phone'
import { showPhoneNotes } from '../../src/ui/phoneNotice'

// A phone opens the gallery in the camera. The signed-in home borrows these
// same cards, so its gallery follows. The `phone` class gives a phone showing
// the desktop site the hero's phone buttons, which landing.css's query misses.
if (isPhone()) {
  document.documentElement.classList.add('phone')
  for (const link of document.querySelectorAll<HTMLAnchorElement>(
    'a[data-cam]',
  ))
    if (link.dataset.cam !== undefined) link.href = link.dataset.cam
}

showPhoneNotes()
