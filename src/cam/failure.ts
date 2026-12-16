import { reason } from '../ui/format'

// The error a camera that stopped by itself leaves behind.
export const CAMERA_ENDED = 'camera ended'

// What a microphone that stopped by itself leaves as the sound's error.
export const MIC_ENDED = 'microphone ended'

// What the page was doing when something went wrong. The shutter's recorder
// words its own errors.
export type During =
  | 'sound'
  | 'captions'
  | 'tilt'
  | 'clip'
  | 'tape'
  | 'second camera'
  | 'camera on B'
  | 'person key'
  | 'shutter'

// Something that went wrong, kept as it was thrown and worded where it is
// shown.
export interface Failure {
  during: During
  error: unknown
}

const SETTINGS = 'Allow it in the browser’s site settings and try again.'

const denied = (e: unknown) =>
  e instanceof DOMException && e.name === 'NotAllowedError'

const CAPTIONS: Record<string, string> = {
  'service-not-allowed':
    'This browser does not offer speech recognition here, so captions are off.',
  'audio-capture': 'Captions could not reach the microphone.',
}

export const failureMessage = ({ during, error }: Failure) =>
  during === 'camera on B' && error === CAMERA_ENDED
    ? 'The camera on B stopped. Another app may have taken it, or the phone let it go in the background.'
    : during === 'sound' && error === MIC_ENDED
      ? 'The microphone stopped, as it does for a call. Turn sound on again to hear the room.'
      : during === 'person key' && error === null
        ? 'The person key stopped working on this phone. Try the colour key on the tune sheet.'
        : during === 'captions' &&
            typeof error === 'string' &&
            error in CAPTIONS
          ? CAPTIONS[error]
          : during === 'sound' && denied(error)
            ? `Microphone access was turned down. ${SETTINGS}`
            : during === 'captions' && error === 'not-allowed'
              ? `Captions need the microphone. ${SETTINGS}`
              : during === 'tilt'
                ? `Motion access was turned down. ${SETTINGS}`
                : during === 'shutter'
                  ? reason(error)
                  : `${during}: ${reason(error)}`
