import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, expect, test } from 'vitest'

import { AgentDialog } from './AgentDialog'

// jsdom has no modal dialogs.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = () => {}
  HTMLDialogElement.prototype.close = () => {}
})

afterEach(() => {
  cleanup()
  window.vsShell = undefined
})

test('in a browser the dialog sends Claude Code to this tab', () => {
  render(<AgentDialog onClose={() => {}} />)
  expect(screen.getByText('Claude Code, driving this tab')).toBeTruthy()
  expect(screen.queryByText('Claude Code, driving this app')).toBeNull()
})

test("in the desktop app the dialog shows this install's MCP command first", () => {
  window.vsShell = {
    desktop: true,
    mirror: false,
    agent: {
      claudeCommand: 'claude mcp add videoskillet -s user -- "/opt/vs" "--mcp"',
      configJson: '{"mcpServers":{}}',
      problem: 'the endpoint did not start',
    },
  }
  render(<AgentDialog onClose={() => {}} />)
  const route = screen.getByText('Claude Code, driving this app')
  const tab = screen.getByText('Claude Code, driving a browser tab')
  expect(
    route.compareDocumentPosition(tab) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(
    screen.getByText(
      'claude mcp add videoskillet -s user -- "/opt/vs" "--mcp"',
    ),
  ).toBeTruthy()
  expect(screen.getByText('the endpoint did not start')).toBeTruthy()
})
