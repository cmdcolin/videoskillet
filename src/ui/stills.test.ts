import { describe, expect, it } from 'vitest'

import { MIX_SHELF, SHELVES } from '../cam/looks'
import { PRESETS } from './presets'

import { existsSync } from 'node:fs'

const missing = (folder: string, names: string[]) =>
  names.filter(n => !existsSync(`public/${folder}/${n}.webp`))

describe('stills', () => {
  it('has one for every look on the camera page', () => {
    const looks = [...SHELVES, MIX_SHELF].flatMap(s => s.looks)
    expect(missing('camthumbs', ['normal', ...looks])).toEqual([])
  })

  it('has one for every preset in the app', () => {
    expect(
      missing(
        'presetthumbs',
        PRESETS.map(p => p.name),
      ),
    ).toEqual([])
  })
})
