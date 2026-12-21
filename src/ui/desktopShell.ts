// What the desktop shell (scripts/desktop) tells the page about itself. The
// web app runs without it; every reader treats it as optional.

// How an MCP client reaches this install: the Claude Code command and the
// config other clients take, both naming this install's own binary. `problem`
// says why the endpoint is not serving, when it is not.
export interface DesktopAgent {
  claudeCommand: string
  configJson: string
  problem?: string
}

export interface DesktopShell {
  desktop: true
  mirror: boolean
  agent?: DesktopAgent
}

declare global {
  interface Window {
    vsShell?: DesktopShell
  }
}

// The shell's menu item asks the page to open the agent dialog with this
// event, dispatched cancelable; the page cancels it to say it opened the
// dialog.
export const CONNECT_AGENT_EVENT = 'vs:connect-agent'

export const desktopAgent = (): DesktopAgent | undefined =>
  typeof window === 'undefined' ? undefined : window.vsShell?.agent
