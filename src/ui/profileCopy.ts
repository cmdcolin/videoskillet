import { readProfiles } from './profileModel'
import { readRecord, removeStored, writeJSON } from './storage'

import type { SavedProfile } from './profileModel'

// The last library this browser fetched, kept so a venue with no network still
// has its presets on the number keys. It is read only when a fetch fails or
// stalls and never written from: every save still goes to Firestore and edits
// the list stored there, so there is nothing to merge (ADR 0005).
const COPY_KEY = 'videoskillet_profiles_copy'

export const keepProfileCopy = (
  uid: string,
  profiles: readonly SavedProfile[],
) => writeJSON(COPY_KEY, { uid, profiles })

export const clearProfileCopy = () => removeStored(COPY_KEY)

/** The copy, or null when there is none or it is another account's. With no
    uid, whoever this browser is signed in as: signing out clears it. */
export function readProfileCopy(uid: string | null): SavedProfile[] | null {
  const stored = readRecord<{ uid?: unknown; profiles?: unknown }>(COPY_KEY, {})
  if (typeof stored.uid !== 'string') return null
  return uid === null || stored.uid === uid
    ? readProfiles(stored.profiles)
    : null
}
