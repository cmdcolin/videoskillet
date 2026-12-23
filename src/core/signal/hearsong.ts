import { EAR_RATE } from './songear'

import type { SongScore } from './songscore'

// A longer file is a mix or a film. Decoding one takes over a gigabyte of
// memory, and a mix holds no one tempo.
const LONGEST_SECONDS = 15 * 60

const secondsOf = (url: string) =>
  new Promise<number>((resolve, reject) => {
    const el = new Audio()
    el.preload = 'metadata'
    el.addEventListener('loadedmetadata', () => resolve(el.duration))
    el.addEventListener('error', () => reject(new Error('no sound to read')))
    el.src = url
  })

const mono = (buffer: AudioBuffer) => {
  const out = new Float32Array(buffer.length)
  for (let c = 0; c < buffer.numberOfChannels; c++)
    buffer.getChannelData(c).forEach((v, i) => {
      out[i]! += v / buffer.numberOfChannels
    })
  return out
}

// Works a score out from a mono sound at EAR_RATE, in a worker.
export const hearSound = (sound: Float32Array<ArrayBuffer>) =>
  new Promise<SongScore | null>((resolve, reject) => {
    const worker = new Worker(new URL('./songearworker.ts', import.meta.url), {
      type: 'module',
    })
    const done = (act: () => void) => {
      worker.terminate()
      act()
    }
    worker.addEventListener('message', (e: MessageEvent<SongScore | null>) =>
      done(() => resolve(e.data)),
    )
    worker.addEventListener('error', () =>
      done(() => reject(new Error('the song could not be heard'))),
    )
    worker.postMessage(sound, [sound.buffer])
  })

// Works out a song's score from its file or its link, in a worker. Null for a
// song with no steady beat, and for a sound this browser cannot decode or
// read, so the caller falls back on the live detector either way.
export const hearSong = async (
  song: Blob | string,
): Promise<SongScore | null> => {
  try {
    const blob =
      typeof song === 'string' ? await (await fetch(song)).blob() : song
    const url = URL.createObjectURL(blob)
    const seconds = await secondsOf(url).finally(() => URL.revokeObjectURL(url))
    if (!(seconds <= LONGEST_SECONDS)) return null
    const ear = new OfflineAudioContext(1, 1, EAR_RATE)
    return await hearSound(
      mono(await ear.decodeAudioData(await blob.arrayBuffer())),
    )
  } catch {
    return null
  }
}
