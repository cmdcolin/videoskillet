import '../theme.css'
import { LabPage } from './LabPage'

document.body.style.margin = '0'

export default function Lab() {
  return <LabPage />
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    window.vf?.destroy({ keepDevice: true })
    window.vf = undefined
  })
}
