---
title: Keying by alpha
date: 2026-11-11
summary:
  The keyer can now cut out transparent PNGs, WebPs and WebMs, so you can put
  anything over your picture without a green screen.
image: /blog/alpha-macaw-poster.webp
imageAlt:
  A giant red, yellow and blue macaw over the Hong Kong skyline at night. The
  bird and the towers are sheared sideways in slabs.
look: '#iurl=https://videoskillet.com/blog/hong-kong.jpg&iurlb=https://videoskillet.com/blog/macaw.webp&set=chromaGain:1.5,crtSat:1.25,bGain:1,bGenlock:1,bKey:1,bKeySource:1,colorUnderMix:1,noiseIre:1.5,chromaNoiseIre:2,underJitterDeg:5,lumaMHz:3.6,demodMHz:0.6,tbWowNs:1500,headSwitchNoise:0.8,headSwitchShiftUs:6,dropoutRate:6,dropoutLenUs:30,killThresh:0,hvRing:0.6,abl:0.6,agc:0,syncSlicer:1,hHold:0.25,hvSagUs:5,crtBloom:0.5,scanBloom:0.4,tbStickNs:6000,accLagLines:30,afpcLagLines:40,timeScale:0.5&mod=bHPosUs:lorenz:0.45:0.3,bVPosLines:smooth:1.08:0.24'
---

The keyer can now cut out anything with a transparent background, so you can put
a macaw over Hong Kong without a green screen.

<figure>
<div class="video-frame" style="--video-aspect: 4 / 3">
<video controls loop muted playsinline preload="none" aria-label="A macaw with its wings spread flies slowly over the Hong Kong skyline at night, while the bird and the towers shear sideways together." poster="/blog/alpha-macaw-poster.webp" src="https://myloveydove.com/videoskillet/blog/alpha-macaw.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>
<figcaption>A transparent picture of a macaw, keyed over a photo and played on a sticking tape</figcaption>
</figure>

A keyer needs to know which parts of picture B to keep. Until now ours went by
colour, so B had to stand in front of a green screen. A transparent file already
says which parts to keep, in its alpha channel, and the keyer now reads that.

To try it, drop a PNG, WebP or WebM with a transparent background on **B** and
set **Key source** to B alpha. **B h position** and **B v position** move it
around, and in this clip two slow random waves turn those two controls.

The keyer sits ahead of the tape and the TV, so the bird and the city go through
the same faults and tear as one picture.

_Pictures:
[Ara macao flying away](https://commons.wikimedia.org/wiki/File:Ara_macao_-flying_away-8a.jpg)
by Robert01
([CC BY-SA 3.0 DE](https://creativecommons.org/licenses/by-sa/3.0/de/deed.en)),
which we cut out of its background, and
[Hong Kong skyscrapers in a night of typhoon](https://commons.wikimedia.org/wiki/File:Hong_Kong_skyscrapers_in_a_night_of_typhoon.jpg)
by Wilfredo Rodríguez (CC0). The clip has the macaw's licence._
