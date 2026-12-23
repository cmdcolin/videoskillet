import { useState } from 'react'

import styles from './Account.module.css'
import { warmSignIn } from './cloud'
import { MenuItem } from './Popover'
import ui from './ui.module.css'

import type { CloudUser } from './cloud'
import type { CloudStatus } from './useSavedProfiles'

// The way in, beside the app menu while nobody is signed in. Gone afterwards:
// signing out is a row of that menu.
export function SignInButton(props: {
  user: CloudUser | null
  status: CloudStatus
  onSignIn: () => void
}) {
  return props.user !== null || props.status === 'loading' ? null : (
    <button
      className={ui.solid}
      title="sign in to keep presets under a name on your account — everything else in the app works signed out"
      // The popup has to open inside the browser's allowance for the click that
      // asked for it, and a first sign-in that spent it downloading the SDK got
      // the window blocked. Pointing at the button is reason enough to fetch.
      onPointerEnter={() => warmSignIn()}
      onFocus={() => warmSignIn()}
      onClick={() => props.onSignIn()}
    >
      sign in
    </button>
  )
}

// Signing out, as a row of the app menu.
export function AccountRow(props: {
  user: CloudUser | null
  closes: string
  onSignOut: () => void
}) {
  const [broken, setBroken] = useState(false)

  if (props.user === null) return null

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
