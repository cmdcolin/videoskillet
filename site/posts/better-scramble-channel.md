---
title: A more realistic scrambled channel
date: 2026-10-15
summary:
  We reworked the scrambled channel preset so the picture tears like a premium
  channel with no decoder, and the colour floods, bands and drops out.
image: /blog/scramble-fight-poster.webp
imageAlt:
  A boxing match on a scrambled channel. The fighters and the referee bend
  sideways in waves, and every arm and leg is a different colour.
look: '#iurl=https://videoskillet.com/blog/dempsey-firpo.jpg&set=scramble:0.7,scrambleMode:0,hDetuneHz:4,agc:1,hHold:0.08,syncSlicer:2,hvSagUs:14,hvRing:0.2,killThresh:2,accLagLines:30,afpcLagLines:40,matrixClip:1,scDetuneKHz:0.06,burstLock:0.3,noiseIre:2,chromaGain:2.2,humMod:0.3,rfSnow:0.06,crtSat:1.3&mod=scDetuneKHz:lorenz:0.2:0.00005'
---

We rebuilt the scrambled channel so it looks like a 1980s premium channel on a
TV with no decoder box.

<figure>
<div class="video-frame" style="--video-aspect: 4 / 3">
<video controls loop muted playsinline preload="none" aria-label="A painted boxing match on a scrambled channel. The fighters wave sideways along the ropes, and their colours keep changing from pink to green to blue." poster="/blog/scramble-fight-poster.webp" src="https://myloveydove.com/videoskillet/blog/scramble-fight.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>
<figcaption>Fight night without a decoder</figcaption>
</figure>

Every line of a TV picture starts with a sync pulse, which tells the TV where
the left edge is. Cable companies weakened those pulses so that only a set with
their box could find them. The pulse is normally the darkest part of the line,
so a TV that has lost it follows the dark parts of the picture instead, and each
line slides sideways to meet them.

The colour goes for a similar reason. A short
[colour burst](https://en.wikipedia.org/wiki/Colorburst) after each pulse tells
the TV which hue is which. The TV here barely holds on to it, so the hues turn
all the way round between the top of the screen and the bottom.

To try it, pick the **scrambled channel** preset, or
[play with a decoder box in the lab](/lab/#story=scrambler).

_Picture:
[Dempsey and Firpo](https://commons.wikimedia.org/wiki/File:Bellows_George_Dempsey_and_Firpo_1924.jpg)
by George Bellows, 1924 (public domain)._
