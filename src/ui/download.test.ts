import { expect, it } from 'vitest'

import { fileName } from './download'

it('numbers a second file in the same second', () => {
  const at = new Date(2026, 11, 16, 9, 5, 7)
  const later = new Date(2026, 11, 16, 9, 5, 8)
  expect(fileName('cam', 'png', at)).toBe(
    'videoskillet-cam-20261216-090507.png',
  )
  expect(fileName('cam', 'png', at)).toBe(
    'videoskillet-cam-20261216-090507-2.png',
  )
  expect(fileName('cam', 'mp4', at)).toBe(
    'videoskillet-cam-20261216-090507-3.mp4',
  )
  expect(fileName('cam', 'png', later)).toBe(
    'videoskillet-cam-20261216-090508.png',
  )
})
