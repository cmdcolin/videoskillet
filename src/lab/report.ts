import { createContext, useContext } from 'react'

import type { EngineFatal } from '../core/gpu/engineSupervisor'

// Where the lab says a graphics fault happened. The lab builds on core alone and
// sends nothing itself, so the page that mounts it passes the sender in.
export type Report = (
  kind: EngineFatal['kind'] | 'gpu',
  message: string,
  fatal: boolean,
) => void

export const ReportContext = createContext<Report>(() => {})

export const useReport = () => useContext(ReportContext)

export const refused = (e: unknown) =>
  `copying a picture failed: ${e instanceof Error ? e.message : String(e)}`
