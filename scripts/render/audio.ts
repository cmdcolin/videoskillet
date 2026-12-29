// Audio for the offline renderer, both directions.
//
// **In**, because without it the picture is wrong rather than merely quiet. The
// audio-reactive controls are not an effect laid on top: `audioBendUs`,
// `audioLoad` and `audioIre` drive vertical hold, HV sag and the demodulator's
// reference, so a look built over a track and rendered in silence comes back
// with the artifacts that should be pumping sitting still. A render with no
// audio is a render of a different board.
//
// **Out**, because the buzz is an output of the instrument. `buzz_tap.wgsl`
// measures the composite the receiver locked to and `signal/buzz.ts` turns it
// into sound, so a bright scene buzzes louder and a head switch clicks on the
// line it damages. None of that survives a silent file.
//
// The offline side is the more defensible of the two paths, and worth saying
// plainly: a browser hands the analyser whatever arrived on its own audio
// clock, where this cuts the window at the frame the render is on. Two renders
// of one take agree here; two live takes never did.

// Declared here rather than imported from `audiostate.ts`, for the reason
// `gpuprof/main.ts` gives about presets: the type graph is followed by
// `deno check`, and `audiostate.ts` reaches `buzz.ts`, which imports its
// worklet through Vite's `?url` and pulls in Web Audio besides. The values all
// come from the bundle; only this shape is restated, and `audiostate.ts` owns
// it — `AnalysisSource` there is what this has to match.
interface AnalysisSource {
  sampleRate: number
  timeDomain: (out: Float32Array) => void
  now: () => number
}

// Mono, float, at one rate whatever the file holds. The onset
// detector works in Hz, so the rate only has to be *known*.
export const AUDIO_RATE = 48000

export async function decodeAudio(path: string): Promise<Float32Array | null> {
  const out = await new Deno.Command('ffmpeg', {
    args: [
      '-v',
      'error',
      '-i',
      path,
      '-vn',
      '-ac',
      '1',
      '-ar',
      String(AUDIO_RATE),
      '-f',
      'f32le',
      '-',
    ],
    stdout: 'piped',
    stderr: 'piped',
  }).output()
  // A file with no audio track is not a failure — most patterns and plenty of
  // clips have none, and the render carries on in silence with the artifacts
  // that do not depend on it.
  if (!out.success || out.stdout.length === 0) return null
  return new Float32Array(
    out.stdout.buffer.slice(
      out.stdout.byteOffset,
      out.stdout.byteOffset + out.stdout.byteLength,
    ),
  )
}

// A track, positioned by frame, presenting itself the way an analyser does.
export class OfflineAnalysis implements AnalysisSource {
  readonly sampleRate = AUDIO_RATE
  private at = 0

  constructor(
    private readonly samples: Float32Array,
    private readonly fps: number,
  ) {}

  // Moves on to the sound that plays while frame `n` is up, by the render's
  // clock. The window ends as the frame does, so a kick shows in the frame it
  // is heard in.
  seek(frame: number): void {
    this.at = Math.round(((frame + 1) / this.fps) * AUDIO_RATE)
  }

  now(): number {
    return this.at / AUDIO_RATE
  }

  timeDomain(out: Float32Array): void {
    const start = this.at - out.length
    for (let i = 0; i < out.length; i++) {
      const at = start + i
      out[i] = at >= 0 && at < this.samples.length ? this.samples[at] : 0
    }
  }
}

// Linear resampling to a whole-number rate. The buzz is one sample per scan
// line, and at 59.94 fps ffmpeg refuses that rate for raw input.
export function resample(
  input: Float32Array,
  from: number,
  to: number,
): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.floor((input.length * to) / from))
  const last = input.length - 1
  for (let i = 0; i < out.length; i++) {
    const x = (i * from) / to
    const j = Math.min(Math.floor(x), last)
    const k = Math.min(j + 1, last)
    out[i] = input[j]! + (input[k]! - input[j]!) * (x - j)
  }
  return out
}

// Where the audio for the file comes from. The buzz is the instrument's own
// output and the source track is what was played into it; a real set makes both
// noises at once, which is why `both` is the default and not a compromise.
export type AudioMode = 'auto' | 'buzz' | 'source' | 'none'

// PCM in the containers that take it, AAC in the ones that do not. ProRes lands
// in a .mov and every NLE expects uncompressed audio beside it.
export const audioCodecFor = (path: string): string[] =>
  /\.(mov|mkv|avi|mxf)$/i.test(path)
    ? ['-c:a', 'pcm_s16le']
    : ['-c:a', 'aac', '-b:a', '256k']

// Fold the rendered picture, the buzz and the source track into one file.
//
// A second pass rather than a second pipe into the first ffmpeg: one process
// takes one stdin, and the alternatives — a fifo, an inherited descriptor — are
// more moving parts than a copy of an already-encoded video stream. `-c:v copy`
// means the picture is not re-encoded, so this costs a file copy and no
// quality.
export async function mux(
  videoPath: string,
  outPath: string,
  buzzPath: string | null,
  sourcePath: string | null,
  buzzRate: number,
): Promise<void> {
  const args = ['-v', 'error', '-y', '-i', videoPath]
  const inputs: string[] = []
  if (buzzPath !== null) {
    args.push(
      '-f',
      'f32le',
      '-ar',
      String(buzzRate),
      '-ac',
      '1',
      '-i',
      buzzPath,
    )
    inputs.push(`${inputs.length + 1}:a`)
  }
  if (sourcePath !== null) {
    args.push('-i', sourcePath)
    inputs.push(`${inputs.length + 1}:a`)
  }
  args.push('-map', '0:v', '-c:v', 'copy')
  if (inputs.length === 1) {
    args.push('-map', inputs[0], ...audioCodecFor(outPath))
  } else if (inputs.length > 1) {
    // Summed rather than laid on separate tracks: what a set does is make both
    // noises through one speaker, and an editor opening two audio streams has
    // to be told which is which.
    args.push(
      '-filter_complex',
      `${inputs.map(i => `[${i}]`).join('')}amix=inputs=${inputs.length}:normalize=0[a]`,
      '-map',
      '[a]',
      ...audioCodecFor(outPath),
    )
  }
  args.push('-shortest', outPath)
  const out = await new Deno.Command('ffmpeg', {
    args,
    stdout: 'piped',
    stderr: 'piped',
  }).output()
  if (!out.success) {
    throw new Error(
      `ffmpeg could not mux the audio:\n${new TextDecoder().decode(out.stderr).trim()}`,
    )
  }
}
