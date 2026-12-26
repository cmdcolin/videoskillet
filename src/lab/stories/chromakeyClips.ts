export const NEBULA_FILE = 'cosmic-cliffs.jpg'

export const LAB_URL = 'https://myloveydove.com/videoskillet/lab'

export const NEBULA_URL = `${LAB_URL}/${NEBULA_FILE}`

export const NEBULA_CREDIT = {
  title: 'Cosmic Cliffs in the Carina Nebula (NIRCam Image)',
  author: 'NASA, ESA, CSA and STScI',
  license: 'Public domain',
  url: 'https://science.nasa.gov/asset/webb/cosmic-cliffs-in-the-carina-nebula-nircam-image/',
}

const MATTED =
  'cut out with a matting model and set against a lit green backing'

export const CLIPS = [
  {
    label: 'ribbon',
    file: 'gymnast-green-screen',
    credit: {
      what: 'Ribbon gymnast from',
      title: 'Varvara Filiou (GRE) ribbon, 2016 Thiais trainings',
      href: 'https://commons.wikimedia.org/wiki/File:Varvara_FILIOU_(GRE)_ribbon_-_2016_Thiais_trainings.webm',
      by: 'thelegendofNeshka',
      licence: 'CC BY 3.0',
      licenceHref: 'https://creativecommons.org/licenses/by/3.0',
      made: MATTED,
    },
  },
  {
    label: 'flamenco',
    file: 'flamenco-green-screen',
    credit: {
      what: 'Flamenco dancer from',
      title: 'Theatre Flamenco Work Sample',
      href: 'https://commons.wikimedia.org/wiki/File:Theatre_Flamenco_Work_Sample.webm',
      by: 'Theatre Flamenco of San Francisco',
      licence: 'CC BY 3.0',
      licenceHref: 'https://creativecommons.org/licenses/by/3.0',
      made: MATTED,
    },
  },
  {
    label: 'ice dance',
    file: 'ice-dance-green-screen',
    credit: {
      what: 'Ice dancers from',
      title: 'Hannah Lim & Ye Quan 2025 Worlds Free Dance lift',
      href: 'https://commons.wikimedia.org/wiki/File:Hannah_Lim_%26_Ye_Quan_2025_Worlds_Free_Dance_lift.webm',
      by: 'FloweringDagwood',
      licence: 'CC BY 4.0',
      licenceHref: 'https://creativecommons.org/licenses/by/4.0',
      made: MATTED,
    },
  },
  {
    label: 'dervish',
    file: 'dervish-green-screen',
    credit: {
      what: 'Whirling dervish from',
      title: 'Drehender Derwisch',
      href: 'https://commons.wikimedia.org/wiki/File:02018_0934_Drehender_Derwisch.webm',
      by: 'Silar',
      licence: 'CC BY-SA 4.0',
      licenceHref: 'https://creativecommons.org/licenses/by-sa/4.0',
      made: MATTED,
    },
  },
  {
    label: 'skeleton',
    file: 'skeleton-green-screen',
    credit: {
      what: 'Dancing skeleton from',
      title: 'Creatures For Chroma Key',
      href: 'https://archive.org/details/EvaVikstromCreaturesForChromaKey',
      by: 'Eva Vikström',
      licence: 'CC BY 3.0',
      licenceHref: 'https://creativecommons.org/licenses/by/3.0',
      made: 'trimmed',
    },
  },
  {
    label: 'skater',
    file: 'skater-green-screen',
    credit: {
      what: 'Figure skater from',
      title: 'Nina Pinzarrone 2025 Worlds Short Program spins',
      href: 'https://commons.wikimedia.org/wiki/File:Nina_Pinzarrone_2025_Worlds_Short_Program_spins.webm',
      by: 'FloweringDagwood',
      licence: 'CC BY 4.0',
      licenceHref: 'https://creativecommons.org/licenses/by/4.0',
      made: MATTED,
    },
  },
] as const
