import { useEffect, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import { ChoiceGroup } from '../ChoiceGroup'
import styles from '../lab.module.css'
import { COLOUR_WALKS, NEGATIVE_ZEBRA, WARM_TORN_SHADOWS, wear } from '../looks'

import type { StoryProps } from '../story'

const LOOKS = [
  { name: 'colour walk', look: COLOUR_WALKS },
  { name: 'torn shadows', look: WARM_TORN_SHADOWS },
  { name: 'negative zebra', look: NEGATIVE_ZEBRA },
] as const

export function BoothPanel({ engine }: StoryProps) {
  const [chosen, setChosen] = useState(0)

  useEffect(() => {
    wear(engine, LOOKS[chosen]!.look)
  }, [engine, chosen])

  return (
    <div className={styles.booth}>
      <ChoiceGroup
        label="Preset"
        options={LOOKS.map(l => l.name)}
        value={chosen}
        onChange={setChosen}
      />
      <div className={styles.row}>
        <button
          type="button"
          className={styles.hold}
          onContextMenu={e => e.preventDefault()}
          onPointerDown={() => engine.preview({ ...DEFAULT_CONTROLS })}
          onPointerUp={() => engine.preview(null)}
          onPointerCancel={() => engine.preview(null)}
          onPointerLeave={() => engine.preview(null)}
          onKeyDown={e => {
            if (e.key === ' ' || e.key === 'Enter')
              engine.preview({ ...DEFAULT_CONTROLS })
          }}
          onKeyUp={() => engine.preview(null)}
          onBlur={() => engine.preview(null)}
        >
          Hold for clean
        </button>
      </div>
    </div>
  )
}
