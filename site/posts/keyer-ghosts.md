---
title: Chroma keying, alpha and freeze frames
date: 2026-11-11
summary:
  The keyer can now cut out transparent pictures, so you can put anything over
  your picture without a green screen and leave freeze frames of it behind.
image: /blog/keyer-swarm-poster.webp
imageAlt:
  A bright blue butterfly on a pile of its own copies, which turn violet, pink
  and brown the older they are.
look: '#iurl=https://myloveydove.com/videoskillet/sources/black.png&iurlb=https://videoskillet.com/blog/morpho.webp&set=chromaGain:1.7,crtSat:1.3,bGain:1,bGenlock:1,bKey:1,bKeySource:1,bKeyFill:2,bKeyFillFraming:1,cfbHold:9,bKeyFillMixA:0.018,bKeyFillHueDeg:12,colorUnderMix:1,noiseIre:2,chromaNoiseIre:7,underJitterDeg:5,lumaMHz:3.2,demodMHz:0.6,tbWowNs:500,headSwitchNoise:0.8,headSwitchShiftUs:1.5,dropoutRate:8,dropoutLenUs:9,killThresh:0,hvRing:0.6,abl:0.6,agc:0.6,syncSlicer:2,hHold:0.25,hvSagUs:14,crtBloom:0.5,scanBloom:0.4&mod=bHPosUs:lorenz:0.6:0.36,bVPosLines:smooth:1.44:0.3'
---

We made the [keyer](https://en.wikipedia.org/wiki/Chroma_key) cut out
transparent pictures, so you can put a butterfly on any picture without a green
screen. It can also leave freeze frames behind, so whatever you key leaves
copies of itself wherever it has been.

<figure>
<div class="video-frame" style="--video-aspect: 4 / 3">
<video controls loop muted playsinline preload="none" aria-label="A blue butterfly flits around a black screen. It leaves a copy wherever it has been, and the copies turn violet, then pink, then brown as they pile up." poster="/blog/keyer-swarm-poster.webp" src="https://myloveydove.com/videoskillet/blog/keyer-swarm.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>
<figcaption>One butterfly and its freeze frames</figcaption>
</figure>

## Transparent pictures

A keyer needs to know which parts of picture B to keep. Ours used to go by
colour alone, so B had to stand in front of a green screen. A transparent file
already says which parts to keep, in its
[alpha channel](https://en.wikipedia.org/wiki/Alpha_compositing), and we made
the keyer read that.

To try it, drop a PNG, WebP or WebM with a transparent background on **B** and
set **Key source** to B alpha. **B h position** and **B v position** move it
around, and in this clip two slow random waves turn those two controls.

The keyer sits ahead of the tape and the TV, so whatever you key goes through
the same faults as the picture behind it.

## Freeze frames

A keyer cuts out picture B and fills the space around it with something else. To
get freeze frames, we fill it with a recording of the keyer's own output from a
few frames ago. That recording already has the butterfly in it, so the old one
shows behind the new one, and the next recording has both.

Each copy also turns a little in hue every time it goes round, so you can tell
how old it is by its colour.

To try it, key something on **B** and set **Fill** to loop bus. **Store hue**
sets how far the colour turns, and **program A in fill** sets how quickly the
old copies fade. At 0 they stay until they fill the screen. You can also
[play with it in the lab](/lab/#story=chromakey).

_Picture:
[Morpho menelaus huebneri](https://commons.wikimedia.org/wiki/File:Morpho_menelaus_huebneri_MHNT_Male.jpg)
by Didier Descouens
([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)), which we cut
out of its background. The clip has the same licence._
