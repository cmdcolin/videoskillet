import { copyOr } from '../core/gpu/copyOr'
import { smpteBars } from '../sources/pattern'
import { reportError } from './errorLog'
import { reason } from './format'

import type { EngineApi } from '../core/gpu/engineapi'

// `copyOr` for the app and /cam/, which report the refusal. Bars go through the
// same copy as the picture, so static, which copies nothing, is the last resort.
export const putPicture = (
  picture: () => void,
  bars: () => void,
  snow: () => void,
): unknown => {
  const failed = copyOr(picture, bars, snow)
  if (failed !== null)
    reportError('gpu', `copying a picture failed: ${reason(failed)}`, false)
  return failed
}

type Still = OffscreenCanvas | ImageBitmap

const TV_STATIC = 1

export const putStillA = (
  engine: Pick<EngineApi, 'setImageSource' | 'setNoiseSource'>,
  still: Still,
  aspect?: number,
) =>
  putPicture(
    () => engine.setImageSource(still, aspect),
    () => engine.setImageSource(smpteBars()),
    () => engine.setNoiseSource(TV_STATIC),
  )

export const putStillB = (
  engine: Pick<EngineApi, 'setImageSourceB' | 'setNoiseSourceB'>,
  still: Still,
) =>
  putPicture(
    () => engine.setImageSourceB(still),
    () => engine.setImageSourceB(smpteBars()),
    () => engine.setNoiseSourceB(TV_STATIC),
  )
