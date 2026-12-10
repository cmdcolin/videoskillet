import { useEffect, useState } from 'react'

import { engineCode } from './engineCode'
import styles from './lab.module.css'

import type { Engine } from '../core/gpu/pipeline'
import type { SourceKind } from './engineCode'

const POLL_MS = 250
const REPO =
  'https://github.com/cmdcolin/videoskillet/blob/main/src/lab/stories/'
const PACKAGE = 'https://jsr.io/@videoskillet/videoskillet'

const SOURCES = import.meta.glob<string>('./stories/*.tsx', {
  query: '?raw',
  import: 'default',
})

type Tab = 'calls' | 'source'

const read = (engine: Engine, source: SourceKind) =>
  engineCode({
    controls: engine.getControls(),
    caption: engine.getCaption(),
    tvDisplay: engine.getTvDisplay(),
    modSlots: engine.getModSlots(),
    source,
  })

export function CodeToggle({
  open,
  onToggle,
}: {
  open: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      className={styles.codeToggle}
      aria-expanded={open}
      aria-controls="lab-code"
      onClick={onToggle}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M8 7l-5 5 5 5M16 7l5 5-5 5" />
      </svg>
      Code
    </button>
  )
}

export function CodePanel({
  engine,
  file,
  source,
  onClose,
}: {
  engine: Engine | null
  file: string
  source: SourceKind
  onClose: () => void
}) {
  const [tab, setTab] = useState<Tab>('calls')
  const [calls, setCalls] = useState({ text: '', changed: new Set<number>() })
  const [raw, setRaw] = useState<{ file: string; text: string } | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (engine !== null && tab === 'calls') {
      const poll = () =>
        setCalls(was => {
          const text = read(engine, source)
          const before = was.text.split('\n')
          return text === was.text
            ? was
            : {
                text,
                changed: new Set(
                  was.text === ''
                    ? []
                    : text
                        .split('\n')
                        .flatMap((l, i) => (before.includes(l) ? [] : [i])),
                ),
              }
        })
      poll()
      const timer = setInterval(poll, POLL_MS)
      return () => clearInterval(timer)
    }
    return undefined
  }, [engine, source, tab])

  useEffect(() => {
    const load = SOURCES[`./stories/${file}.tsx`]
    if (tab === 'source' && raw?.file !== file && load !== undefined) {
      void load().then(text => setRaw({ file, text }))
    }
  }, [tab, file, raw])

  const text =
    tab === 'calls' ? calls.text : raw?.file === file ? raw.text : 'Loading…'

  return (
    <aside id="lab-code" className={styles.code} aria-label="Code">
      <div className={styles.codeHead}>
        <div className={styles.codeTabs} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'calls'}
            onClick={() => setTab('calls')}
          >
            Engine calls
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'source'}
            onClick={() => setTab('source')}
          >
            {file}.tsx
          </button>
        </div>
        <button
          type="button"
          className={styles.codeAction}
          onClick={() => {
            void navigator.clipboard.writeText(text).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            })
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
        <button
          type="button"
          className={styles.codeAction}
          aria-label="Close the code"
          onClick={onClose}
        >
          ✕
        </button>
      </div>
      <p className={styles.codeNote}>
        {tab === 'calls' ? (
          <>
            What this experiment has set on the engine right now, from{' '}
            <a href={PACKAGE}>@videoskillet/videoskillet</a>. Move a control and
            its line lights up.
          </>
        ) : (
          <>
            The experiment's own source,{' '}
            <a href={`${REPO}${file}.tsx`}>on GitHub</a>.
          </>
        )}
      </p>
      <pre className={styles.codeBody}>
        <code>
          {text.split('\n').map((line, i) => (
            <span
              key={`${i}:${line}`}
              className={styles.codeLine}
              data-changed={tab === 'calls' && calls.changed.has(i)}
            >
              {line === '' ? ' ' : line}
            </span>
          ))}
        </code>
      </pre>
    </aside>
  )
}
