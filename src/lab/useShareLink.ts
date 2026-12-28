import { useEffect, useState } from 'react'

import { copyLink, shareLink, useMediaQuery } from '../ui/LabDiagram'
import { flushParams } from './hashParams'

const SAID_MS = 2500

// Hands on the address, which holds the whole session. A phone opens its share
// sheet, and anything else copies the link. `said` is what came of it, for a
// moment.
export function useShareLink(title: string) {
  const coarse = useMediaQuery('(pointer: coarse)')
  const [said, setSaid] = useState('')
  useEffect(() => {
    if (said === '') return undefined
    const id = setTimeout(() => setSaid(''), SAID_MS)
    return () => clearTimeout(id)
  }, [said])
  const share = () => {
    flushParams()
    const url = location.href
    void (coarse ? shareLink(url, title) : copyLink(url)).then(setSaid)
  }
  return {
    said: said === '' ? '' : `${said[0]!.toUpperCase()}${said.slice(1)}`,
    share,
  }
}
