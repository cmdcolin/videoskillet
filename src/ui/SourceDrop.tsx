import { useEffect, useState } from 'react'

import styles from './SourceDrop.module.css'

import type { StashSlot } from './fileStash'

const playable = (file: File) => /^(video|image)\//.test(file.type)

const hasFiles = (e: DragEvent) =>
  e.dataTransfer?.types.includes('Files') === true

const urlIn = (text: string) => {
  const t = text.trim()
  return /^https?:\/\/\S+$/.test(t) ? t : null
}

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA')

export function SourceDrop(props: {
  onFile: (slot: StashSlot, file: File) => void
  onUrl: (slot: StashSlot, url: string) => void
}) {
  const [over, setOver] = useState<StashSlot | null>(null)
  const { onFile, onUrl } = props
  useEffect(() => {
    let depth = 0
    const enter = (e: DragEvent) => {
      if (hasFiles(e)) {
        depth++
        setOver(e.shiftKey ? 'b' : 'a')
      }
    }
    const move = (e: DragEvent) => {
      if (hasFiles(e)) {
        e.preventDefault()
        setOver(e.shiftKey ? 'b' : 'a')
      }
    }
    const leave = (e: DragEvent) => {
      if (hasFiles(e)) {
        depth = Math.max(0, depth - 1)
        if (depth === 0) setOver(null)
      }
    }
    const drop = (e: DragEvent) => {
      if (hasFiles(e)) {
        e.preventDefault()
        depth = 0
        setOver(null)
        const file = [...(e.dataTransfer?.files ?? [])].find(playable)
        if (file !== undefined) onFile(e.shiftKey ? 'b' : 'a', file)
      }
    }
    const paste = (e: ClipboardEvent) => {
      if (!typing(e.target)) {
        const file = [...(e.clipboardData?.files ?? [])].find(playable)
        const url = urlIn(e.clipboardData?.getData('text') ?? '')
        if (file !== undefined) onFile('a', file)
        else if (url !== null) onUrl('a', url)
      }
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragover', move)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragover', move)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
      window.removeEventListener('paste', paste)
    }
  }, [onFile, onUrl])
  return over === null ? null : (
    <div className={styles.overlay}>
      <div className={styles.card}>
        drop to play on {over.toUpperCase()}
        <small>
          {over === 'a'
            ? 'hold shift for source B'
            : 'let go of shift for source A'}
        </small>
      </div>
    </div>
  )
}
