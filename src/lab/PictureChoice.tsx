import { ToggleButtonGroup } from '../ui/LabDiagram'
import styles from './lab.module.css'
import { ASKS, CHOICES, indexOf } from './pictureKeys'

import type { OwnPicture } from './ownPicture'
import type { PictureKeys } from './pictureKeys'

export function PictureChoice({
  own,
  keys,
}: {
  own: OwnPicture
  keys: PictureKeys
}) {
  return (
    <div className={styles.pictureChoice}>
      <ToggleButtonGroup
        label="Picture"
        options={CHOICES.map(c => c.label)}
        value={indexOf(own.from)}
        focusOnly={ASKS}
        onChange={i => keys.press(CHOICES[i]!.from)}
      />
      {keys.fileInput}
    </div>
  )
}
