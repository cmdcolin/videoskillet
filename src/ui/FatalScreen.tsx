import { publicUrl } from '../publicUrl'
import { cx } from './cx'
import styles from './FatalScreen.module.css'
import ui from './ui.module.css'

import type { EngineFatal } from '../core/gpu/engineSupervisor'

export interface Fatal {
  title: string
  body: string
  // What the browser said, in its own words.
  detail?: string
  // 'lost' is a device the driver took away — reloading rebuilds it and works.
  // 'hung' is a GPU process that stopped completing work; it outlives the page,
  // so a reload lands on the same wedged process. Offering the same button for
  // both is what made the old screen tell the user not to reload next to a
  // reload button.
  //
  // 'budget' is neither: nothing has failed yet. The app needs a WebGPU device in
  // a tab that has already destroyed one that was presenting, and it is saying so
  // while there is still a painting page to say it on. The only action that works
  // is a new tab, so that is the only button that is offered — a reload lands right
  // back here, in a tab that is no better off. Under 0004 that state is reachable
  // only through `?gpudestroy=1`, so in practice this screen belongs to whoever is
  // re-measuring the browser bug.
  //
  // 'build' is a shader or pipeline this browser rejects. WebGPU works and the
  // app is at fault, so the screen asks for a report and offers no reload.
  //
  // 'software' is WebGPU running on the CPU. The browser has WebGPU, so the
  // body says which setting to change, and the reload is for after it.
  kind: EngineFatal['kind'] | 'budget'
  // A 'lost' that only the browser's own reload undoes, so there is no button.
  browserReload?: true
  // 'budget' only: spend the session anyway. The ceiling is measured from one
  // browser on one OS, so the gate has to be arguable with — see declineDevice.
  onOverride?: () => void
}

export function FatalScreen({ fatal }: { fatal: Fatal }) {
  return (
    <div className={styles.fatalWrap}>
      <div className={styles.fatalCard}>
        {fatal.kind === 'unavailable' ? null : (
          <>
            <h1 className={styles.fatalTitle}>{fatal.title}</h1>
            <p
              style={{
                margin: '0 0 14px',
                ...(fatal.kind === 'build' && {
                  whiteSpace: 'pre-wrap',
                  fontFamily: 'monospace',
                  fontSize: 12,
                }),
              }}
            >
              {fatal.body}
            </p>
            {fatal.detail === undefined ? null : (
              <p style={{ margin: '0 0 14px', overflowWrap: 'anywhere' }}>
                The browser reported: {fatal.detail}
              </p>
            )}
          </>
        )}
        {fatal.kind === 'unavailable' ? (
          <>
            {/* Whoever is reading this did not come here to be told a fact
                about their browser. They followed a link to see the thing, so
                what they get is the one move that fixes it, the thing moving,
                and the page where the rest of it is. */}
            <div className={styles.fatalHeadlineRow}>
              <h1 className={styles.fatalHeadline}>
                This browser can’t run videoskillet.
              </h1>
              <img
                className={styles.fatalMark}
                src={publicUrl('favicon.svg')}
                alt=""
              />
            </div>
            <p className={styles.fatalLead}>
              This app requires WebGPU. On a computer, use a current Chrome or
              Edge with hardware acceleration turned on, or Firefox Nightly on
              Linux. On an iPhone or iPad, update to iOS 18.2 or later.
            </p>
            {/* The cat, which is what this screen showed before it was briefly
                one of the recorded demos. It is a dark tape transfer and it does
                sit low against a card this colour — but it is a picture of
                something being damaged, and the demo that replaced it was
                bright noise with no subject in it. On the one screen a visitor
                without WebGPU ever sees, a recognisable thing coming apart says
                what the program does and abstract noise does not.

                Do not re-encode `demo-v2.mp4` to make it lighter: its GOP
                spacing is a measured fixture (`cue.ts`, `mp4demux.ts`,
                `cuecheck.mjs`, `demuxcheck.mjs`). The poster beside it is a
                frame of it at 5.5s, where the cat reads most clearly. */}
            <video
              className={styles.fatalVideo}
              src={publicUrl('demo-v2.mp4')}
              poster={publicUrl('demo-v2.webp')}
              autoPlay
              muted
              loop
              playsInline
            />
            {/* `publicUrl('')` is the deploy root, which is the landing page and
                its gallery — relative, so it is right on videoskillet.com and
                from any sub-path the build is served from. */}
            <a className={styles.fatalHome} href={publicUrl('')}>
              See what it does →
            </a>
            <p className={styles.fatalWhy}>
              <a
                className={styles.fatalLink}
                href="https://github.com/cmdcolin/videoskillet"
                target="_blank"
                rel="noreferrer"
              >
                Source on GitHub
              </a>
            </p>
          </>
        ) : fatal.kind === 'budget' ? (
          <>
            {/* An anchor and not a window.open: a link can be middle-clicked,
                copied and dragged, and no popup blocker has an opinion about it.
                `location.href` is the live look — useUrlState keeps the address
                bar current — so the new tab lands on the picture this one had. */}
            <a
              className={cx(ui.btn, ui.active)}
              href={location.href}
              target="_blank"
              rel="noreferrer"
            >
              open this patch in a new tab
            </a>
            <p className={ui.muted} style={{ margin: '14px 0 0' }}>
              Measured on Firefox Nightly / Linux: handing back a WebGPU device
              that has been presenting stops the browser giving that tab
              animation frames, and the next document in the tab inherits it —
              reloading included. <code>scripts/devicetear.mjs</code> reproduces
              it in about a minute, and <code>docs/adr/0004</code> has the
              numbers.
            </p>
            {fatal.onOverride === undefined ? null : (
              <p className={ui.muted} style={{ margin: '14px 0 0' }}>
                {/* Left available on purpose. If this browser has no such
                    ceiling, refusing would be the app breaking itself over
                    another browser's bug. */}
                <button className={ui.btn} onClick={fatal.onOverride}>
                  use another device anyway
                </button>
              </p>
            )}
          </>
        ) : fatal.kind === 'build' ? (
          <p className={ui.muted} style={{ margin: 0 }}>
            This is a bug in videoskillet. Please{' '}
            <a
              className={styles.fatalLink}
              href="https://github.com/cmdcolin/videoskillet/issues"
              target="_blank"
              rel="noreferrer"
            >
              report it
            </a>{' '}
            with the message above and the name of your browser.
          </p>
        ) : fatal.kind === 'hung' ? (
          <>
            <p style={{ margin: '0 0 14px' }}>
              Close this browser tab and open the app again.
            </p>
            <p className={ui.muted} style={{ margin: '0 0 14px' }}>
              The GPU process is shared across tabs and outlives this page, so
              reloading usually lands on the same wedged one.
            </p>
            <button className={ui.btn} onClick={() => location.reload()}>
              reload anyway
            </button>
          </>
        ) : fatal.browserReload === true ? null : (
          <button
            className={cx(ui.btn, ui.active)}
            onClick={() => location.reload()}
          >
            reload
          </button>
        )}
      </div>
    </div>
  )
}
