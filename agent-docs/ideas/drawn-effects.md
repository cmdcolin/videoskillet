# Drawn effects, kept for later

Six effects were built for the lab in December 2026 and taken out the same
month. Each one redraws the picture before it becomes video, so none of them is
a fault in an analog signal, which is what this app is for. They were fun, and
this page is for the day there is a place for looks that are not analog.

## Get the code back

Commit `d4a0bcb6` is the last one that runs with five of them in it. `eddf05d7`
is the last with liquid light. To see them running:

```sh
git worktree add --detach .claude/worktrees/drawn d4a0bcb6
cd .claude/worktrees/drawn && pnpm install && pnpm dev
```

They are in the lab under `#story=audioglitch`, and their sliders are under
Source A. To read one file, use `git show d4a0bcb6:src/core/signal/melt.ts`.

Each effect is a clock in `src/core/signal/`, a class in `src/core/gpu/` and its
shaders. They share `boxkit.ts`, `boxlib.ts` and `subjectkey.ts`, which are
still here for the colour burst with the parts only these effects used cut out.
Take those three files from the old commit as well. `strikes.ts` finds the kick
in a control. Give the sliders new ids if 437 to 440 or 444 to 460 have been
used since.

## The effects

The settings are the ones the lab used, with the kick on the first control of
each at full depth.

| Effect       | What it does                                                                              | Files                                            | Settings                                                                          |
| ------------ | ----------------------------------------------------------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------- |
| Film burn    | The picture catches fire along its outlines and burns through to a copy in other colours. | `filmburn.ts`, `burn_*.wgsl`                     | `filmBurn`, `filmBurnSpeed` 1, `filmBurnLipS` 0.15, `filmBurnPrintDeg` 119        |
| Melting film | The picture runs down in strings, brightest parts fastest, and draws back up.             | `melt.ts`, `melt_*.wgsl`                         | `meltHeat`, `meltStringPx` 14, `meltDyes` 0.32, `meltSetS` 0.04                   |
| Static shock | Branching lightning jumps off the outlines in a new colour each kick.                     | `staticarc.ts`, `arc_*.wgsl`                     | `staticVolts`, `staticCrooked` 6, `staticThick` 1, `staticHoldS` 0.15             |
| Photocopier  | A lamp runs down the picture and prints each line in one ink as it was at that moment.    | `copier.ts`, `copier.wgsl`                       | `copyLamp`, `copySweepS` 0.24, `copyInkS` 0.36, `copyHueDeg` 133, `copyGrain` 0.6 |
| Oil film     | Ripples run out from the outlines, bend the picture and split its light into colours.     | `oilfilm.ts`, `oil_*.wgsl`                       | `oilCharge`, `oilDepthPx` 110, `oilTint` 1.6, `oilSettleS` 0.1                    |
| Liquid light | The picture marbles like coloured liquid in a dish and unwinds to where it started.       | `liquid.ts`, `liquid_*.wgsl` (commit `eddf05d7`) | `liquidStir`, `liquidSwirlPx` 85, `liquidDyes` 0.3, `liquidUnwindS` 0.05          |

## What the user said

- **Film burn**: "its kinda fun but a bit 'digital' looking".
- **Oil film**: "theyre fun but just not really our scope".
- **Liquid light**: "does not look like analog glitch which worries me".
- The other three went out under the same rule, with no verdict of their own.

## If they come back

- Give them a place of their own, apart from the analog looks. Beside those they
  look out of place.
- Film burn needs less even bubbles and a softer edge to the hole. Round blobs,
  dots of one size and a clean cut-out edge are what looked digital.
- Carry coordinates through a simulation and read the picture through them at
  the end. Carrying the colours blurs them.

Three more got only as far as a prototype shader: coloured powder, wet paint and
fruit-machine reels. `docs/IDEAS.md` says how each one looked. On the dev laptop
the shaders are `powder.wgsl`, `drag.wgsl` and `reels.wgsl` in
`/media/cdiesh/Beezle/videoskillet-agentreel/kick-show/tools/`. Clips of the
finished six are in `kick-show/final/` and `colour-burst/final/` on that drive.
