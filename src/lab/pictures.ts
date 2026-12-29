// The stills a lab page can open on, cropped to 4:3 in `public/lab/pictures/`.
// One bold subject each, because a picture that holds still shows what an effect
// does to it.
const commons = (name: string) =>
  `https://commons.wikimedia.org/wiki/File:${name}`

const PUBLIC_DOMAIN = 'Public domain'

export const PICTURES = {
  medusa: {
    name: 'Medusa',
    credit: {
      title: 'Medusa',
      author: 'Caravaggio',
      license: PUBLIC_DOMAIN,
      url: commons('Caravaggio_-_Medusa_-_Google_Art_Project.jpg'),
    },
  },
  vertumnus: {
    name: 'Vertumnus',
    credit: {
      title: 'Vertumnus',
      author: 'Giuseppe Arcimboldo',
      license: PUBLIC_DOMAIN,
      url: commons('Arcimboldovertemnus.jpeg'),
    },
  },
  sharaku: {
    name: 'Kabuki actor',
    credit: {
      title: 'Otani Oniji III',
      author: 'Toshusai Sharaku',
      license: PUBLIC_DOMAIN,
      url: commons('Toshusai_Sharaku-_Otani_Oniji,_1794.jpg'),
    },
  },
  judith: {
    name: 'Judith',
    credit: {
      title: 'Judith I',
      author: 'Gustav Klimt',
      license: PUBLIC_DOMAIN,
      url: commons('Gustav_Klimt_039.jpg'),
    },
  },
  wave: {
    name: 'Great Wave',
    credit: {
      title: 'The Great Wave off Kanagawa',
      author: 'Hokusai',
      license: PUBLIC_DOMAIN,
      url: commons('Tsunami_by_hokusai_19th_century.jpg'),
    },
  },
  spacewalk: {
    name: 'Spacewalk',
    credit: {
      title: 'Bruce McCandless II during EVA in 1984',
      author: 'NASA',
      license: PUBLIC_DOMAIN,
      url: commons('Bruce_McCandless_II_during_EVA_in_1984.jpg'),
    },
  },
  lightning: {
    name: 'Lightning',
    credit: {
      title: '2018 05 14 Extremes Wetter',
      author: 'Friedrich Haag',
      license: 'CC BY-SA 4.0',
      url: commons('004_2018_05_14_Extremes_Wetter.jpg'),
    },
  },
} as const

export const pictureFile = (id: keyof typeof PICTURES) => `pictures/${id}.jpg`
