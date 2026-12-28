---
title: 'More scramble channels: Oak Sigma and VideoCipher II'
date: 2026-11-11
summary:
  We made two more scrambler presets, Oak Sigma and VideoCipher II. Without a
  decoder you get a speckled ribbon of encrypted sound down the screen and the
  picture as a negative.
image: /blog/scramble-moon-poster.webp
imageAlt:
  A drawing of the moon with a rocket in its eye, as a negative in one bright
  colour. A ribbon of black-and-white speckle winds down the right edge.
look: '#iurl=https://videoskillet.com/blog/moon-rocket.jpg&set=scramble:1,scrambleMode:7,vFreqHz:61.4,hDetuneHz:4,agc:0,hHold:0.1,hvSagUs:22,hvRing:0.2,killThresh:0,accLagLines:30,afpcLagLines:40,chromaGain:1.7,matrixClip:1,scDetuneKHz:0,burstLock:0.3,noiseIre:2.5,syncSlicer:1,rfSnow:0.05,humMod:0.35,abl:0.6,timeScale:0.5&mod=vFreqHz:lorenz:0.1:0.0004,scDetuneKHz:lorenz:0.2:0.000003'
---

We made two more scrambler presets,
[Oak Sigma](https://en.wikipedia.org/wiki/Oak_Industries) and
[VideoCipher II](https://en.wikipedia.org/wiki/Videocipher). Without a decoder
you get the picture as a negative, with a ribbon of black-and-white speckle down
the screen.

<figure>
<div class="video-frame" style="--video-aspect: 4 / 3">
<video controls loop muted playsinline preload="none" aria-label="A negative of the moon with a rocket in its eye. It sways sideways while its one colour drifts from blue to green to pink, and a speckled ribbon winds down the right edge." poster="/blog/scramble-moon-poster.webp" src="https://myloveydove.com/videoskillet/blog/scramble-moon.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>
<figcaption>Oak Sigma</figcaption>
</figure>

The speckle is the sound. Both systems took out the sync pulse at the start of
every line and sent encrypted sound data in its place. The TV catches on the
data when it looks for the pulse, and the data is different on every line, so
the edge of the picture comes out ragged.

Both systems also turned the picture negative. VideoCipher II does it all the
time, and Oak Sigma switches between positive and negative every few seconds.

To try them, pick the **Oak Sigma** or **VideoCipher II** preset.

_We took Sigma's timing from Oak's US patents
[4,336,553](https://patents.google.com/patent/US4336553A) and
[4,340,906](https://patents.google.com/patent/US4340906A), and VideoCipher II's
from Communications Technology (June 1986, page 70). Picture:
[Le voyage dans la lune](https://commons.wikimedia.org/wiki/File:Le_voyage_dans_la_lune_drawing.jpg)
by Georges Méliès, 1902 (public domain)._
