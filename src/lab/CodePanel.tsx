import { useEffect, useRef, useState } from 'react'

import { engineCode } from './engineCode'
import styles from './lab.module.css'

import type { Engine } from '../core/gpu/pipeline'
import type { SourceKind } from './engineCode'

const POLL_MS = 250
const REPO =
  'https://github.com/cmdcolin/videoskillet/blob/main/src/lab/stories/'
const AI_GUIDE = 'https://videoskillet.com/guide/ai/'
const PACKAGE = 'https://jsr.io/@videoskillet/videoskillet'

const SOURCES = import.meta.glob<string>(
  ['./stories/*.tsx', '!./stories/*.test.tsx'],
  {
    query: '?raw',
    import: 'default',
  },
)

type Tab = 'example' | 'calls' | 'source' | 'agent'

const agentBrief = () =>
  [
    'Play the videoskillet lab, an analog TV simulator, in this tab:',
    location.href,
    '',
    '- Run window.vfLab.help() in the page first. It lists every verb.',
    '- window.vfLab.state() reads what is on the set.',
    '- Look at a screenshot before you call a picture done.',
    '- Keep the tab in front, because a hidden tab stops drawing.',
  ].join('\n')

const exampleUrl = (id: string) =>
  new URL(`examples/${id}.html`, document.baseURI).href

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
  id,
  source,
  onClose,
}: {
  engine: Engine | null
  id: string
  source: SourceKind
  onClose: () => void
}) {
  const [tab, setTab] = useState<Tab>('example')
  const [calls, setCalls] = useState({ text: '', changed: new Set<number>() })
  const [raw, setRaw] = useState<{ key: string; text: string } | null>(null)
  const rawKey = `${tab}:${id}`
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
    const load =
      tab === 'example'
        ? () => fetch(exampleUrl(id)).then(r => r.text())
        : tab === 'source'
          ? SOURCES[`./stories/${id}.tsx`]
          : undefined
    if (raw?.key !== rawKey && load !== undefined) {
      void load().then(text => setRaw({ key: rawKey, text }))
    }
  }, [tab, id, raw, rawKey])

  const text =
    tab === 'agent'
      ? agentBrief()
      : tab === 'calls'
        ? calls.text
        : raw?.key === rawKey
          ? raw.text
          : 'Loading…'
  const body = useRef<HTMLPreElement>(null)
  const scriptAt =
    tab === 'example' ? text.indexOf('<script type="module">') : -1

  useEffect(() => {
    const pre = body.current
    const script = pre?.querySelector<HTMLElement>('[data-script]')
    if (pre !== null && script !== null && script !== undefined) {
      pre.scrollTop = script.offsetTop - pre.offsetTop
    }
  }, [scriptAt, rawKey])

  useEffect(() => {
    // Below 1200 px the panel lies over the page, so Escape closes it.
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !window.matchMedia('(min-width: 1200px)').matches
      )
        onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <aside id="lab-code" className={styles.code} aria-label="Code">
      <div className={styles.codeHead}>
        <div className={styles.codeTabs} role="tablist">
          <button
            type="button"
            className={styles.codeTab}
            role="tab"
            aria-selected={tab === 'example'}
            onClick={() => setTab('example')}
          >
            Example
          </button>
          <button
            type="button"
            className={styles.codeTab}
            role="tab"
            aria-selected={tab === 'calls'}
            onClick={() => setTab('calls')}
          >
            Live state
          </button>
          <button
            type="button"
            className={styles.codeTab}
            role="tab"
            aria-selected={tab === 'source'}
            onClick={() => setTab('source')}
          >
            {id}.tsx
          </button>
          <button
            type="button"
            className={styles.codeTab}
            role="tab"
            aria-selected={tab === 'agent'}
            onClick={() => setTab('agent')}
          >
            Agent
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
        {tab === 'agent' ? (
          <>
            An AI agent such as Claude Code can play this experiment. Run{' '}
            <code className={styles.command}>claude --chrome</code> and paste
            this in.{' '}
            <a href={AI_GUIDE} target="_blank" rel="noreferrer">
              More on agents ↗
            </a>
          </>
        ) : tab === 'example' ? (
          <>
            One HTML file that stands this experiment up on its own, with its
            controls, from <a href={PACKAGE}>@videoskillet/videoskillet</a>.{' '}
            <a href={exampleUrl(id)} target="_blank" rel="noreferrer">
              Run it ↗
            </a>
          </>
        ) : tab === 'calls' ? (
          <>
            What this experiment has set on the engine right now. Move a control
            and its line lights up.
          </>
        ) : (
          <>
            The experiment's own source,{' '}
            <a href={`${REPO}${id}.tsx`}>on GitHub</a>.
          </>
        )}
      </p>
      <pre ref={body} className={styles.codeBody} data-prose={tab === 'agent'}>
        <code>
          {text.split('\n').map((line, i) => (
            <span
              key={`${i}:${line}`}
              className={styles.codeLine}
              data-changed={tab === 'calls' && calls.changed.has(i)}
              data-script={
                scriptAt >= 0 && line.includes('<script type="module">')
                  ? true
                  : undefined
              }
            >
              {line === '' ? ' ' : line}
            </span>
          ))}
        </code>
      </pre>
    </aside>
  )
}
