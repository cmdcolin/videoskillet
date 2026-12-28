---
title: Audio-reactive glitches
date: 2026-12-12
summary:
  We connected sound to our simulated TV. Play a track, use the mic or share a
  tab, and each kick drum breaks up the picture for a moment.
image: /blog/audio-scream-poster.webp
imageAlt:
  A screaming Medusa in orange light, with thick ridged bands of violet
  spreading from her face, her mouth and her snakes.
look: '#iurl=https://videoskillet.com/blog/medusa.jpg&set=burstHueHz:0.02,colorUnderMix:1,noiseIre:3,chromaNoiseIre:7,underJitterDeg:5,lumaMHz:3.2,demodMHz:0.6,tbWowNs:300,headSwitchNoise:0.8,headSwitchShiftUs:1.5,dropoutRate:8,dropoutLenUs:9,killThresh:0,hvRing:0.6,abl:0.6,agc:0.6,syncSlicer:2,hHold:0.25,hvSagUs:2,chromaGain:1.5,crtSat:1.2,looseOn:1,looseAt:0.42,looseSlip:1,loosePull:7&mod=burstLoop:hit:1:1,looseUnevenUs:hit:1:0.9'
---

We connected sound to our simulated TV, so a kick drum can set off almost any
glitch in it. Play this one with the sound on.

<figure>
<div class="video-frame" style="--video-aspect: 4 / 3">
<video controls playsinline preload="none" aria-label="A painting of a screaming Medusa. Static and tearing build up over her while the music has no drums. When the drums come in, each kick spreads coloured bands from her face and mouth, and later each clap cuts her face into strips that slide sideways and come back together." poster="/blog/audio-scream-poster.webp" src="https://myloveydove.com/videoskillet/blog/audio-scream.mp4"></video>
<button type="button" class="video-play-overlay" aria-label="Play video"><span class="video-play-icon" aria-hidden="true"></span></button>
</div>
<figcaption>The kick sets off a colour burst, and the clap pulls the tape</figcaption>
</figure>

The kick sets off a colour burst, which points a simulated camera at its own
screen. The camera picks out the shape of the face, puts it back on the screen a
little larger, then picks that one out too, so outlines spread from the face
until they wear away. The kick switches the camera on for a moment.

Halfway through, the clap starts to [pull the tape](/blog/tape-glitches/). The
strips slide out of line and settle back before the next beat.

## Use your own sound

[Open these glitches in the app](/app/#iurl=https://videoskillet.com/blog/medusa.jpg&set=burstHueHz:0.02,colorUnderMix:1,noiseIre:3,chromaNoiseIre:7,underJitterDeg:5,lumaMHz:3.2,demodMHz:0.6,tbWowNs:300,headSwitchNoise:0.8,headSwitchShiftUs:1.5,dropoutRate:8,dropoutLenUs:9,killThresh:0,hvRing:0.6,abl:0.6,agc:0.6,syncSlicer:2,hHold:0.25,hvSagUs:2,chromaGain:1.5,crtSat:1.2,looseOn:1,looseAt:0.42,looseSlip:1,loosePull:7&mod=burstLoop:hit:1:1,looseUnevenUs:hit:1:0.9),
where the kick sets off both, then pick a sound under **♪** on the **Audio**
stage. It takes the mic, a file, the clip's own soundtrack or
[another tab](/guide/faq/#how-do-i-drive-it-with-sound-from-youtube-or-another-tab).
If you have no song at hand, try our loops:
[techno](https://myloveydove.com/videoskillet/blog/audio-track-techno.mp3),
[breakbeat](https://myloveydove.com/videoskillet/blog/audio-track-breaks.mp3)
and
[sub drops](https://myloveydove.com/videoskillet/blog/audio-track-subdrops.mp3).

[The lab](/lab/#story=audioglitch&patch=burst) has a beat built in and a list of
other glitches for the kick to set off.

## Update, 23 December 2026

The glitch now lands on the kick. When you pick a song with a steady beat under
**File…**, we find its kicks ahead of time and draw each hit early enough that
you see it as you hear it. We allow for the delay of your speakers and screen,
including Bluetooth headphones, which play almost a fifth of a second late.

We also tell the kick from a loud bassline better, and nothing fires in a break
until the kick comes back. We still miss some kicks in broken beats.

## Update, 27 December 2026

Live sound, such as the mic or a shared tab, now lands on the beat too, once we
have picked up a steady one. In the song we tested, 106 of 113 kicks got their
hit on time, up from 19.

We also connected [Bender](https://cmdcolin.github.io/bender/), our circuit-bent
synth. In [Bender and the TV](/lab/#story=bender), one pad bends its sound and
your picture together.

_Music: "Lava" by Acidrain, from [Maridia](https://archive.org/details/gruen011)
([CC BY-SA 2.5](https://creativecommons.org/licenses/by-sa/2.5/)), cut to 18
seconds. The clip has the same licence. Painting:
[Medusa](https://commons.wikimedia.org/wiki/File:Caravaggio_-_Medusa_-_Google_Art_Project.jpg)
by Caravaggio (public domain)._
