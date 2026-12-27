import { useState } from 'react'

import Lab from './lab/main'
import { ReportContext } from './lab/report'
import { labGallery } from './labGallery'
import { reportError } from './ui/errorLog'

// The lab as the site mounts it: the lab itself, the gallery's looks for its home
// page, and the app's error reports.
// Only graphics faults are reported. Readers run code of their own here, and an
// error in it would reach window's error event like one of ours.
export default function LabIsland() {
  const [gallery] = useState(labGallery)
  return (
    <ReportContext value={reportError}>
      <Lab gallery={gallery} />
    </ReportContext>
  )
}
