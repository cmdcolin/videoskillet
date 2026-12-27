import { afterEach, expect, test, vi } from 'vitest'

import { labGallery } from './labGallery'
import { DEMOS } from './ui/demos'
import { PHONE } from './ui/phone'

const onPhone = (phone: boolean) =>
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    matches: media === PHONE && phone,
  }))

afterEach(() => vi.unstubAllGlobals())

test('holds every look in the gallery', () => {
  onPhone(false)
  expect(
    labGallery()
      .looks.map(l => l.name)
      .toSorted(),
  ).toEqual(DEMOS.map(d => d.name).toSorted())
})

test('opens a look in the app, and in the camera on a phone', () => {
  const { link } = DEMOS.find(d => d.name === 'Spicey')!
  const href = () => labGallery().looks.find(l => l.name === 'Spicey')!.href
  onPhone(false)
  expect(href()).toBe(`/app/${link}`)
  onPhone(true)
  expect(href()).toBe(`/cam/#${link.slice(1)}&name=Spicey`)
})
