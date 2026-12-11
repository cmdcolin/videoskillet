import styles from '../lab.module.css'

const BY_SA = 'https://creativecommons.org/licenses/by-sa/4.0'

const PHOTOS = [
  {
    what: 'Remote',
    author: 'Singh852',
    page: 'https://commons.wikimedia.org/wiki/File:BW5040_Bondwell.jpg',
  },
  {
    what: 'VCR',
    author: 'Dillan Payne',
    page: 'https://commons.wikimedia.org/wiki/File:Magnavox_CMWV-405_VCR.jpg',
  },
  {
    what: 'Decoder',
    author: 'OddityArchive',
    page: 'https://commons.wikimedia.org/wiki/File:ONTV_Box_-_front.jpg',
  },
]

export function PhotoCredits() {
  return (
    <p className={styles.credit}>
      <span>
        {PHOTOS.map(({ what, author, page }, i) => (
          <span key={what}>
            {i === 0 ? '' : ', '}
            {what}: <a href={page}>{author}</a>
          </span>
        ))}
        , <a href={BY_SA}>CC BY-SA 4.0</a>, cut out
      </span>
    </p>
  )
}
