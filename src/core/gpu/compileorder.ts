import { compileInTurnNextTime, compilesInTurn } from './gpulosses'
import { trace } from './trace'

// How many unfinished shaders a trace line names.
const NAMED = 4

// Compiles every shader and keeps the results by label. They go all at once,
// which Chrome finishes a third sooner (docs/OPTIMIZATIONS.md). On a browser
// that has lost its GPU while compiling they go one at a time, which holds less
// memory at once and leaves the trace naming the shader it stopped on.
//
// `compile` sets `dropped` when the device went away under it.
export async function compileAll<L extends string, T>(
  lost: Promise<unknown>,
  shaders: readonly (readonly [L, string])[],
  compile: (label: L, src: string) => Promise<{ built: T; dropped: boolean }>,
) {
  const inTurn = compilesInTurn()
  const began = performance.now()
  const made = new Map<L, T>()
  const finished = new Set<L>()
  const state = { lost: false }
  void lost.then(() => {
    state.lost = true
  })
  const one = async ([label, src]: readonly [L, string]) => {
    const { built, dropped } = await compile(label, src)
    if (dropped) state.lost = true
    if (!state.lost) finished.add(label)
    made.set(label, built)
  }
  if (inTurn) for (const shader of shaders) await one(shader)
  else await Promise.all(shaders.map(one))

  const how = inTurn ? 'one at a time' : 'all at once'
  const ms = Math.round(performance.now() - began)
  if (state.lost) {
    const left = shaders.map(([label]) => label).filter(l => !finished.has(l))
    trace.add(
      'compileLost',
      `${finished.size}/${shaders.length} ${how} in ${ms}ms, next ${left.slice(0, NAMED).join(' ')}`,
    )
    compileInTurnNextTime()
  } else trace.add('compiled', `${shaders.length} ${how} in ${ms}ms`)
  return made
}
