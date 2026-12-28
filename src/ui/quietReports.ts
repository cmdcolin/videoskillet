import { pageSearch } from '../core/gpu/env'
import { readStored, removeStored, writeString } from './storage'

// Error and take reports are emailed out, so a browser we are testing in keeps
// its own to itself. Automated browsers and pages served from this machine are
// quiet without being asked. `?noreports=1` on any page makes a browser we use
// by hand quiet from then on, and `?noreports=0` undoes it.
const KEY = 'videoskillet_no_reports'

const LOCAL = ['localhost', '127.0.0.1', '[::1]']

export function rememberQuiet(search: string) {
  const asked = new URLSearchParams(search).get('noreports')
  if (asked === '0') removeStored(KEY)
  else if (asked !== null) writeString(KEY, '1')
}

export const reportsQuiet = (
  hostname = location.hostname,
  automated = navigator.webdriver,
) => automated || LOCAL.includes(hostname) || readStored(KEY) !== null

// Read as the module loads, before the app rewrites the address bar.
rememberQuiet(pageSearch())
