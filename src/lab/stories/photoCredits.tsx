import { use } from 'react'
import { createPortal } from 'react-dom'

import { CreditsLine } from '../creditsLine'

import type { ReactNode } from 'react'

const BY_SA_4 = {
  name: 'CC BY-SA 4.0',
  url: 'https://creativecommons.org/licenses/by-sa/4.0',
}
const BY_SA_2_5 = {
  name: 'CC BY-SA 2.5',
  url: 'https://creativecommons.org/licenses/by-sa/2.5',
}
const BY_SA_3 = {
  name: 'CC BY-SA 3.0',
  url: 'https://creativecommons.org/licenses/by-sa/3.0',
}

const PHOTOS = [
  {
    what: 'Remote',
    author: 'Singh852',
    page: 'https://commons.wikimedia.org/wiki/File:BW5040_Bondwell.jpg',
    licence: BY_SA_4,
  },
  {
    what: 'Decoder',
    author: 'OddityArchive',
    page: 'https://commons.wikimedia.org/wiki/File:ONTV_Box_-_front.jpg',
    licence: BY_SA_4,
  },
  {
    what: 'Dimmer',
    author: 'BrokenSphere',
    page: 'https://commons.wikimedia.org/wiki/File:Electric_residential_lighting_dimmer_switch.JPG',
    licence: BY_SA_3,
  },
  {
    what: 'Vision mixer',
    author: 'grm_wnr',
    page: 'https://commons.wikimedia.org/wiki/File:Sony_BVS-3200CP_vision_mixer.jpg',
    licence: BY_SA_3,
  },
  {
    what: 'Mallet',
    author: 'Metoc',
    page: 'https://commons.wikimedia.org/wiki/File:Gummihammer.png',
    licence: BY_SA_2_5,
  },
] as const

export type PhotoName = (typeof PHOTOS)[number]['what']

// One credit, drawn in the page's credits line.
export function Credit({ children }: { children: ReactNode }) {
  const line = use(CreditsLine)
  return line === null ? null : createPortal(<span>{children}</span>, line)
}

// Each page credits the photos it shows, and only those.
export function PhotoCredits({ only }: { only: readonly PhotoName[] }) {
  return PHOTOS.filter(({ what }) => only.includes(what)).map(
    ({ what, author, page, licence }) => (
      <Credit key={what}>
        {what}: <a href={page}>{author}</a>,{' '}
        <a href={licence.url}>{licence.name}</a>
      </Credit>
    ),
  )
}
