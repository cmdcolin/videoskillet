import { Suspense, lazy, useEffect, useState } from 'react'

import '../theme.css'
import { atHome } from './hashParams'
import { LabHome } from './LabHome'

import type { Look } from './LabHome'

document.body.style.margin = '0'

// The page and its engine load beside the home page, so the tiles are up first
// and a tile still opens at once.
const page = import('./LabPage')
const LabPage = lazy(() => page.then(m => ({ default: m.LabPage })))

export default function Lab({ gallery }: { gallery: readonly Look[] }) {
  const [home, setHome] = useState(atHome)
  useEffect(() => {
    const follow = () => setHome(atHome())
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])
  return home ? (
    <LabHome gallery={gallery} />
  ) : (
    <Suspense>
      <LabPage />
    </Suspense>
  )
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    window.vf?.destroy({ keepDevice: true })
    window.vf = undefined
  })
}
