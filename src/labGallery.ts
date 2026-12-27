import { DEMOS } from './ui/demos'
import { cameraLink, isPhone } from './ui/phone'

import type { Look } from './lab/LabHome'

// The strongest pictures lead, and the rest follow in the gallery's order.
const FIRST = [
  'Spicey',
  'Rainborb',
  'Chaos black and white feedback',
  '1-800-s-video',
  'Jitterbug',
  'My lord',
  'Zebrabell',
  'Phaseyhaze',
  'Chromakeyskater',
  'Sandwich séance',
  "I can't believe it's not analog butter",
  'Wonkitize me',
]

const place = (name: string) =>
  FIRST.includes(name) ? FIRST.indexOf(name) : FIRST.length

// The gallery as the lab's home page shows it. A phone opens a look in the
// camera, as the site's home page does.
export const labGallery = (): Look[] => {
  const phone = isPhone()
  return DEMOS.toSorted((a, b) => place(a.name) - place(b.name)).map(
    ({ name, still, link }) => ({
      name,
      still,
      href: phone ? cameraLink(link.slice(1), name) : `/app/${link}`,
    }),
  )
}
