// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { ShareDialog } from './ShareDialog'

// jsdom has no modal dialogs.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = () => {}
  HTMLDialogElement.prototype.close = () => {}
})
afterEach(cleanup)

const open = (recording: boolean) => {
  const acts = {
    onCopy: vi.fn(() => Promise.resolve(true)),
    onGrabStill: vi.fn(),
    onToggleRecord: vi.fn(),
    onClose: vi.fn(),
  }
  render(
    <ShareDialog
      shareUrl="https://videoskillet.com/app/"
      readableUrl="https://videoskillet.com/app/"
      recording={recording}
      {...acts}
    />,
  )
  return acts
}

it('keeps a still or a video from the share dialog, and gets out of the way', () => {
  const acts = open(false)
  fireEvent.click(screen.getByText('record a video'))
  expect(acts.onToggleRecord).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByText('save a still'))
  expect(acts.onGrabStill).toHaveBeenCalledOnce()
  expect(acts.onClose).toHaveBeenCalledTimes(2)
})

it('offers to stop a recording that is already running', () => {
  open(true)
  expect(screen.getByText('stop recording')).toBeTruthy()
})
