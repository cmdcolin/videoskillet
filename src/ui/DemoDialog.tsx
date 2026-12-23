import { publicUrl } from '../publicUrl'
import styles from './DemoDialog.module.css'
import { DEMOS } from './demos'
import { Dialog } from './Dialog'

// The lab experiments that take apart a fault some demo is built on. The names
// are the lab's own (src/lab/stories), which the app does not load.
const EXPERIMENTS = [
  { id: 'feedback', name: 'Video feedback' },
  { id: 'chromakey', name: 'Chroma key' },
  { id: 'vhs', name: 'VHS deck' },
  { id: 'loosecable', name: 'Loose cable' },
  { id: 'pinchfont', name: 'Character generator faults' },
]

export function DemoDialog(props: {
  onOpen: (query: string) => void
  onClose: () => void
}) {
  return (
    <Dialog title="Demos" size="paint" onClose={() => props.onClose()}>
      <div className={styles.grid}>
        {DEMOS.map(demo => (
          <button
            key={demo.name}
            className={styles.card}
            title={demo.says}
            onClick={() => {
              props.onOpen(demo.link)
              props.onClose()
            }}
          >
            <img
              className={styles.still}
              src={demo.still}
              alt=""
              loading="lazy"
              decoding="async"
            />
            <span className={styles.name}>{demo.name}</span>
          </button>
        ))}
      </div>
      <p className={styles.note}>
        A demo is a whole board, so it loads its own pictures into A and B.
      </p>
      <p className={styles.note}>
        Take one fault apart in the lab:{' '}
        {EXPERIMENTS.map((experiment, i) => (
          <span key={experiment.id}>
            {i === 0 ? null : ' · '}
            <a
              href={publicUrl(`lab/#story=${experiment.id}`)}
              target="_blank"
              rel="noreferrer"
            >
              {experiment.name}
            </a>
          </span>
        ))}
      </p>
    </Dialog>
  )
}
