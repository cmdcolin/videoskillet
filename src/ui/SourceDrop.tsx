import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { mediaKind } from './fsAccess'
import styles from './SourceDrop.module.css'

import type { StashSlot } from './fileStash'

const playable = (file: File) => /^(video|image)\//.test(file.type)

const sound = (file: { type: string }) => file.type.startsWith('audio/')

const hasFiles = (e: DragEvent) =>
  e.dataTransfer?.types.includes('Files') === true

const parsed = (text: string) => {
  try {
    return new URL(text)
  } catch {
    return null
  }
}

const clipUrlIn = (text: string, home: string) => {
  const t = text.trim()
  const url = /^https?:\/\/\S+$/.test(t) ? parsed(t) : null
  return url !== null &&
    url.origin !== home &&
    mediaKind(url.pathname) === 'video'
    ? t
    : null
}

const typing = (target: EventTarget | null) =>
  target !== null &&
  'tagName' in target &&
  (target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    ('isContentEditable' in target && target.isContentEditable === true))

interface Over {
  slot: StashSlot
  body: HTMLElement
  song: boolean
}

export function SourceDrop(props: {
  onFile: (slot: StashSlot, file: File) => void
  onUrl: (slot: StashSlot, url: string) => void
  // A dropped or pasted song. It takes no source slot.
  onSound: (file: File) => void
}) {
  const anchor = useRef<HTMLSpanElement>(null)
  const [over, setOver] = useState<Over | null>(null)
  const { onFile, onUrl, onSound } = props
  useEffect(() => {
    const show = (e: DragEvent, body: HTMLElement) => {
      const slot = e.shiftKey ? 'b' : 'a'
      const items = [...(e.dataTransfer?.items ?? [])]
      const song = items.length > 0 && items.every(sound)
      setOver(prev =>
        prev?.slot === slot && prev.body === body && prev.song === song
          ? prev
          : { slot, body, song },
      )
    }
    const paste = (e: ClipboardEvent) => {
      if (!typing(e.target)) {
        const file = [...(e.clipboardData?.files ?? [])].find(playable)
        const url = clipUrlIn(
          e.clipboardData?.getData('text') ?? '',
          window.location.origin,
        )
        const song = [...(e.clipboardData?.files ?? [])].find(sound)
        if (file !== undefined) onFile('a', file)
        else if (song !== undefined) onSound(song)
        else if (url !== null) onUrl('a', url)
      }
    }
    const listen = (view: Window) => {
      let depth = 0
      const enter = (e: DragEvent) => {
        if (hasFiles(e)) {
          depth++
          show(e, view.document.body)
        }
      }
      const move = (e: DragEvent) => {
        if (hasFiles(e)) {
          e.preventDefault()
          show(e, view.document.body)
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
          const files = [...(e.dataTransfer?.files ?? [])]
          const file = files.find(playable)
          const song = files.find(sound)
          if (file !== undefined) onFile(e.shiftKey ? 'b' : 'a', file)
          else if (song !== undefined) onSound(song)
        }
      }
      view.addEventListener('dragenter', enter)
      view.addEventListener('dragover', move)
      view.addEventListener('dragleave', leave)
      view.addEventListener('drop', drop)
      view.addEventListener('paste', paste)
      return () => {
        view.removeEventListener('dragenter', enter)
        view.removeEventListener('dragover', move)
        view.removeEventListener('dragleave', leave)
        view.removeEventListener('drop', drop)
        view.removeEventListener('paste', paste)
      }
    }
    const home = anchor.current?.ownerDocument.defaultView ?? window
    const stops = [...new Set([window, home])].map(listen)
    return () => {
      for (const stop of stops) stop()
    }
  }, [onFile, onUrl, onSound])
  return (
    <>
      <span ref={anchor} hidden />
      {over === null
        ? null
        : createPortal(
            <div className={styles.overlay}>
              <div className={styles.card}>
                {over.song ? (
                  'drop to play this song'
                ) : (
                  <>
                    drop to play on {over.slot.toUpperCase()}
                    <small>
                      {over.slot === 'a'
                        ? 'hold shift for source B'
                        : 'let go of shift for source A'}
                    </small>
                  </>
                )}
              </div>
            </div>,
            over.body,
          )}
    </>
  )
}
