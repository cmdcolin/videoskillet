import { useState } from 'react'

import styles from './Account.module.css'
import { warmSignIn } from './cloud'
import { MenuItem } from './Popover'

import type { CloudUser } from './cloud'
import type { CloudStatus } from './useSavedProfiles'

// Signing in or out, as a row of the app menu. The saved presets pane offers a
// sign-in of its own, where it is needed.
export function AccountRow(props: {
  user: CloudUser | null
  status: CloudStatus
  closes: string
  onSignIn: () => void
  onSignOut: () => void
}) {
  const [broken, setBroken] = useState(false)

  // The popup has to open inside the browser's allowance for the click that
  // asked for it, and a first sign-in that spent it downloading the SDK got the
  // window blocked. Pointing at the row is reason enough to fetch.
  if (props.user === null)
    return props.status === 'loading' ? (
      <div className={styles.who}>checking your account…</div>
    ) : (
      <div
        className={styles.row}
        onPointerEnter={() => warmSignIn()}
        onFocus={() => warmSignIn()}
      >
        <MenuItem
          icon="→"
          label="sign in"
          hint=""
          title="sign in to keep presets under a name on your account — everything else in the app works signed out"
          closes={props.closes}
          onClick={() => props.onSignIn()}
        />
      </div>
    )

  const name = props.user.name ?? props.user.uid.slice(0, 6)
  const photo = props.user.photo
  return (
    <MenuItem
      icon={
        <>
          {/* CROSS_REPO_SYNC(account-avatar) */}
          {photo === null || broken ? (
            <span className={styles.initial} aria-hidden>
              {(name.trim()[0] ?? '?').toUpperCase()}
            </span>
          ) : (
            <img
              className={styles.avatar}
              src={photo}
              alt=""
              // Google serves an avatar only to a request that names no
              // referrer.
              referrerPolicy="no-referrer"
              onError={() => setBroken(true)}
            />
          )}
          {/* CROSS_REPO_SYNC_END(account-avatar) */}
        </>
      }
      label="sign out"
      hint={name}
      title={`signed in as ${name}. The library stays on your account, this browser just stops showing it`}
      closes={props.closes}
      onClick={props.onSignOut}
    />
  )
}
