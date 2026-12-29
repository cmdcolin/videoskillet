---
title: Audio-reactive glitches
date: 2026-12-12
summary:
  We connected sound to our simulated TV. Play a track, use the mic or share a
  tab, and each kick drum breaks up the picture for a moment.
image: /blog/audio-lightning-poster.webp
imageAlt:
  A lightning storm over a dark tree, with each bolt repeated in gold across a
  violet sky.
look: '#iurl=https://videoskillet.com/blog/lightning.jpg&set=colorUnderMix:1,noiseIre:3,chromaNoiseIre:7,underJitterDeg:5,lumaMHz:3.2,demodMHz:0.6,tbWowNs:300,headSwitchNoise:0.8,headSwitchShiftUs:1.5,dropoutRate:8,dropoutLenUs:9,killThresh:0,hvRing:0.6,abl:0.6,agc:0.6,syncSlicer:2,hHold:0.25,hvSagUs:3,chromaGain:1.8,crtSat:1.3,burstHueHz:0.4,looseOn:1,looseAt:0.42,looseSlip:1,loosePull:9&mod=burstLoop:hit:1:1,vSize:hit:1:0.09,looseUnevenUs:hit:1:0.9'
---

We connected sound to our simulated TV, so a kick drum can set off almost any
glitch in it. Play this one with the sound on.

<figure>
<div class="video-frame" style="--video-aspect: 4 / 3">
<video controls playsinline preload="none" aria-label="A lightning storm at night over a single tree. The drums come in after a second. Each kick repeats the lightning across the sky in a new colour, and it fades before the next one. Later, each clap cuts the picture into strips that slide sideways and come back together." poster="/blog/audio-lightning-poster.webp" src="https://myloveydove.com/videoskillet/blog/audio-lightning.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>
<figcaption>The kick sets off a burst of coloured copies, and the clap pulls the tape</figcaption>
</figure>

Each kick switches on a simulated camera for a moment and points it at its own
screen. The camera picks out the lightning and puts it back on the screen a
little larger, then picks that copy out too. Coloured copies spread across the
sky until they wear away.

Halfway through, the clap starts to [pull the tape](/blog/tape-glitches/). The
strips slide out of line and settle back before the next beat.

## How to load the music you're playing in another tab into videoskillet

In Chrome or Edge on a computer, open **♪ sound** in videoskillet and pick
**shared tab**. Chrome asks what to share, so pick the tab with the music and
press **Share with Audio**. For Spotify or another app on Windows, pick **Entire
Screen** and turn on its switch for system audio.

<figure>
<div class="video-frame" style="--video-aspect: 1280 / 880">
<video controls playsinline preload="none" aria-label="A screen recording of Chrome. Music plays in one tab. In the videoskillet tab, the sound menu is opened and shared tab is picked. Chrome asks what to share, the music tab is picked and Share with Audio is pressed. A callout points at Entire Screen and says to pick it and turn on system audio for Spotify or another app on Windows. Chrome stays on the videoskillet tab, and the lightning flashes on every beat." poster="/blog/audio-shared-tab-poster.webp" src="https://myloveydove.com/videoskillet/blog/audio-shared-tab-callout.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>
</figure>

[Open the lightning in the app](/app/#iurl=https://videoskillet.com/blog/lightning.jpg&set=colorUnderMix:1,noiseIre:3,chromaNoiseIre:7,underJitterDeg:5,lumaMHz:3.2,demodMHz:0.6,tbWowNs:300,headSwitchNoise:0.8,headSwitchShiftUs:1.5,dropoutRate:8,dropoutLenUs:9,killThresh:0,hvRing:0.6,abl:0.6,agc:0.6,syncSlicer:2,hHold:0.25,hvSagUs:3,chromaGain:1.8,crtSat:1.3,burstHueHz:0.4,looseOn:1,looseAt:0.42,looseSlip:1,loosePull:9&mod=burstLoop:hit:1:1,vSize:hit:1:0.09,looseUnevenUs:hit:1:0.9)
to try it. For a phone or another browser, see
[the FAQ](/guide/faq/#how-do-i-drive-it-with-sound-from-youtube-or-another-tab),
or use [the lab](/lab/#story=audioglitch&patch=burst), which has a beat built
in.

## Update, 23 December 2026: hits land on the kick

When you pick a song with a steady beat under **song file**, we now find its
kicks ahead of time and draw each hit early enough that you see it as you hear
it. We allow for the delay of your speakers and screen, including Bluetooth
headphones, which play almost a fifth of a second late.

We also tell the kick from a loud bassline better, and nothing fires in a break
until the kick comes back. We still miss some kicks in broken beats.

## Update, 27 December 2026: live sound and Bender

Live sound, such as the mic or a shared tab, now lands on the beat too, once we
have picked up a steady one. In the song we tested, 106 of 113 kicks got their
hit on time, up from 19.

We also connected [Bender](https://cmdcolin.github.io/bender/), our circuit-bent
synth. In [Bender and the TV](/lab/#story=bender), one pad bends its sound and
your picture together.

_Music: "Lava" and "Poseidon" by Acidrain, from
[Maridia](https://archive.org/details/gruen011)
([CC BY-SA 2.5](https://creativecommons.org/licenses/by-sa/2.5/)), cut short.
Photo:
[Extremes Wetter](https://commons.wikimedia.org/wiki/File:004_2018_05_14_Extremes_Wetter.jpg)
by Friedrich Haag
([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)), cropped. The
clips are under CC BY-SA 4.0._
