import { isPhone } from '../../src/ui/phone'
import { showPhoneNotes } from '../../src/ui/phoneNotice'

// A phone opens the gallery in the camera. The signed-in home borrows these
// same cards, so its gallery follows.
if (isPhone()) {
  for (const link of document.querySelectorAll<HTMLAnchorElement>(
    'a[data-cam]',
  ))
    if (link.dataset.cam !== undefined) link.href = link.dataset.cam
}

showPhoneNotes()
