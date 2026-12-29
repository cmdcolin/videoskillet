import type { Controls } from '../../core/controls'

// A preset sets where every joystick and fader stands. The joysticks keep the
// same jobs under all of them.
export const PRESETS: readonly {
  slug: string
  name: string
  patch: Partial<Controls>
}[] = [
  { slug: 'both', name: 'both loops', patch: {} },
  { slug: 'echoes', name: 'torn echoes', patch: { fbMix: 0 } },
  {
    // Each lap lands almost on the last, so the copies pile up in place.
    slug: 'tight',
    name: 'tight loop',
    patch: {
      fbMix: 0,
      cfbDelayUs: 0.1,
      cfbLines: 0,
      cfbFilterMHz: 4,
      cfbFilterBoost: 2.25,
    },
  },
  { slug: 'zebra', name: 'living zebra', patch: { cfbMix: 0 } },
  {
    slug: 'howl',
    name: 'howlround',
    patch: { fbMix: 0, cfbFilterBoost: 2.5 },
  },
  {
    slug: 'burn',
    name: 'rainbow burn',
    patch: { cfbFilterMHz: 3.6, cfbFilterBoost: 2.6 },
  },
  {
    // Only the colour goes round, over the live brightness.
    slug: 'colour',
    name: 'acid colour',
    patch: {
      fbMix: 0,
      cfbReturn: 1,
      cfbGain: 1.5,
      cfbKeyLevel: 10,
      cfbDelayUs: 1.2,
      cfbLines: 2,
    },
  },
]

export const LOOP_SLUGS = PRESETS.map(p => p.slug)

export const LOOP_NAMES = PRESETS.map(p => p.name)
