// The stills a lab page can open on, cropped to 4:3 in `public/lab/pictures/`.
// One bold subject each, because a picture that holds still shows what an effect
// does to it.
const commons = (name: string) =>
  `https://commons.wikimedia.org/wiki/File:${name}`

const PUBLIC_DOMAIN = 'Public domain'

export const PICTURES = {
  weyden: {
    name: 'Lady in a veil',
    credit: {
      title: 'Portrait of a Lady',
      author: 'Rogier van der Weyden',
      license: PUBLIC_DOMAIN,
      url: commons(
        'Rogier_van_der_Weyden_-_Portrait_of_a_Lady_-_Google_Art_Project.jpg',
      ),
    },
  },
  christus: {
    name: 'Young girl',
    credit: {
      title: 'Portrait of a Young Girl',
      author: 'Petrus Christus',
      license: PUBLIC_DOMAIN,
      url: commons(
        'Petrus_Christus_-_Portrait_of_a_Young_Woman_-_Google_Art_Project.jpg',
      ),
    },
  },
  ermine: {
    name: 'Lady with an Ermine',
    credit: {
      title: 'Lady with an Ermine',
      author: 'Leonardo da Vinci',
      license: PUBLIC_DOMAIN,
      url: commons(
        'Lady_with_an_Ermine_-_Leonardo_da_Vinci_(adjusted_levels).jpg',
      ),
    },
  },
  madamex: {
    name: 'Madame X',
    credit: {
      title: 'Portrait of Madame X',
      author: 'John Singer Sargent',
      license: PUBLIC_DOMAIN,
      url: commons(
        'Madame_X_(Madame_Pierre_Gautreau),_John_Singer_Sargent,_1884_(unfree_frame_crop).jpg',
      ),
    },
  },
  lilith: {
    name: 'Lady Lilith',
    credit: {
      title: 'Lady Lilith',
      author: 'Dante Gabriel Rossetti',
      license: PUBLIC_DOMAIN,
      url: commons('Dante_Gabriel_Rossetti_-_Lady_Lilith.jpg'),
    },
  },
  redhat: {
    name: 'Girl with a Red Hat',
    credit: {
      title: 'Girl with a Red Hat',
      author: 'Johannes Vermeer',
      license: PUBLIC_DOMAIN,
      url: commons('Vermeer_-_Girl_with_a_Red_Hat.JPG'),
    },
  },
  mucha: {
    name: 'Woman in flowers',
    credit: {
      title: 'F. Champenois Imprimeur-Éditeur',
      author: 'Alphonse Mucha',
      license: PUBLIC_DOMAIN,
      url: commons('Alfons_Mucha_-_F._Champenois_Imprimeur-Éditeur.jpg'),
    },
  },
  primavesi: {
    name: 'Mäda Primavesi',
    credit: {
      title: 'Mäda Primavesi',
      author: 'Gustav Klimt',
      license: PUBLIC_DOMAIN,
      url: commons('Gustav_Klimt_050.jpg'),
    },
  },
  emilie: {
    name: 'Emilie Flöge',
    credit: {
      title: 'Portrait of Emilie Flöge',
      author: 'Gustav Klimt',
      license: PUBLIC_DOMAIN,
      url: commons('Klimt_-_Porträt_Emilie_Flöge_-_1902.jpeg'),
    },
  },
  adele: {
    name: 'Adele Bloch-Bauer',
    credit: {
      title: 'Portrait of Adele Bloch-Bauer I',
      author: 'Gustav Klimt',
      license: PUBLIC_DOMAIN,
      url: commons(
        'Gustav_Klimt,_1907,_Adele_Bloch-Bauer_I,_Neue_Galerie_New_York.jpg',
      ),
    },
  },
  beauties: {
    name: 'Three Beauties',
    credit: {
      title: 'Three Beauties of the Present Day',
      author: 'Kitagawa Utamaro',
      license: PUBLIC_DOMAIN,
      url: commons(
        'Utamaro_(1793)_Three_Beauties_of_the_Present_Time,_MFAB_21.6382.jpg',
      ),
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
