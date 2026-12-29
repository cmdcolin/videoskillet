---
title: Scrambled cable and satellite channels
date: 2026-11-11
summary:
  We simulated the scrambled premium channels of the 1980s, as a TV showed them
  with no decoder box. The presets cover Jerrold and General Instrument cable
  boxes, VideoCipher II and Oak Sigma.
image: /blog/scramble-catalogue.webp
imageAlt:
  A 1984 swimwear catalogue cover through the scrambled channel. The model and
  the grid of swimsuit photos beside her are torn into wavy slabs, with her arms
  acid green, her face violet and her legs magenta.
look: '#preset=scrambledChannel&set=scramble:0.7,scrambleMode:0,chromaGain:1.8&iurl=https://upload.wikimedia.org/wikipedia/commons/f/f9/%D7%A7%D7%98%D7%9C%D7%95%D7%92_1984_-_1.jpg'
---

We simulated the scrambled premium channels of the 1980s, as a TV showed them
with no decoder box.

## How pay channels scrambled the picture

<div class="postPair">
<figure>
<img loading="lazy" src="/blog/oak-ontv-decoder.webp" alt="An ON TV decoder box: a black front panel in a woodgrain frame, with the striped blue ON logo and &quot;Subscription TV&quot; on the left, an OFF/ON knob on the right, and &quot;Tune TV to ch 3 for ON&quot; below it." style="aspect-ratio: 1280 / 563">
<figcaption>A decoder box for ON TV, a US pay channel</figcaption>
</figure>
<div>

Pay channels sent the same signal to everyone and
[scrambled](https://en.wikipedia.org/wiki/Television_encryption) it on purpose.
Subscribers rented a box that put it back together. Everyone else saw a picture
that rolled, tore and flashed.

</div>
</div>

## Jerrold and General Instrument

[Jerrold](https://en.wikipedia.org/wiki/Jerrold_Electronics) and
[General Instrument](https://en.wikipedia.org/wiki/General_Instrument) cable
systems weakened the sync pulses, which tell the TV where each line starts.

<figure style="margin: 1.5rem 0;">
<img style="margin: 0; width: 100%; aspect-ratio: 1480 / 1012; background: white;" loading="lazy" src="/blog/radio-electronics-1987-tri-mode-fig1.webp" alt="A waveform diagram that draws one stretch of signal three times, labelled clear, 6dB and 10dB. We drew each row's black level as a dashed blue line and pointed a blue arrow at its sync pulse. In the clear row the arrow is labelled sync below black and the pulse dips under the line. In the 6dB row it is labelled sync at black and the pulse rests on the line. In the 10dB row it is labelled sync above black and the whole gap floats over the line.">
<figcaption>A TV finds each line by the pulse that dips below black. At 6 dB and 10 dB the scrambler lifts the pulse to black or above it. Radio-Electronics, February 1987, page 44, with our marks in blue.</figcaption>
</figure>

<div class="postPair">
<figure>
<img loading="lazy" src="/blog/scramble-before.webp" alt="A 1980 swimwear model in a zebra-print swimsuit and a white cape, arms spread against wood panelling, clean apart from noise and a soft cast.">
<figcaption>The TV still finds the sync</figcaption>
</figure>
<figure>
<img loading="lazy" src="/blog/scramble-colour-loops.webp" alt="The same model with the cape torn into wavy slabs, the cape pink, the wall behind her bright green and a band of red across her legs.">
<figcaption>The TV loses the sync</figcaption>
</figure>
</div>

Without sync, the TV starts each line in the wrong place, so the picture tears.
It also looks for its colour reference, the
[burst](https://en.wikipedia.org/wiki/Color_burst), in the wrong part of the
line. It averages the burst over 30 to 40 lines, so one bad reading recolours a
whole band.

We made two harsher versions:

- [Turbo sync loss](/app/#preset=turboSyncLoss&iurl=https://upload.wikimedia.org/wikipedia/commons/f/f9/%D7%A7%D7%98%D7%9C%D7%95%D7%92_1984_-_1.jpg)
  slides the picture sideways until it wraps around the edge.
- [Foghorn](/app/#set=scramble:1,scrambleMode:3,decoderDb:10,rfSnow:0.14,hHold:0.08,syncSlicer:2,agc:1,chromaGain:1.5,crtSat:1.4,noiseIre:2,hDetuneHz:4,hvSagUs:14,hvRing:0.2,afpcLagLines:40,humMod:0.3,scDetuneKHz:0.06,burstLock:0.3,accLagLines:30,matrixClip:1,ghostGain:0.1,ghostDelayUs:1.2&mod=rfSnow:lorenz:0.15:0.12,hDetuneHz:lorenz:0.25:0.0015,hvSagUs:lorenz:0.15:0.05&iurl=https://upload.wikimedia.org/wikipedia/commons/4/40/Pink_sunglasses_on_swimsuit_model_%286080359110%29.jpg)
  simulates a decoder box on a weak signal. The box misses some of its timing
  pulses, so some lines reach the TV still scrambled.

## VideoCipher II

[VideoCipher II](https://en.wikipedia.org/wiki/Videocipher) scrambled satellite
channels. It replaced the sync with sound data, which shows up as a speckled
ribbon, and it inverted the picture. The brightest parts then sink below black,
where the TV mistakes them for sync and tears the picture.

<div class="postPair">
<figure>
<div class="video-frame" style="--video-aspect: 4 / 3">
<video
  style="object-fit: fill"
  aria-label="Five seconds of the 1984 catalogue cover through VideoCipher II. The picture is torn into wavy horizontal slabs of red, violet, green and yellow that shift and recolour, and a ribbon of black-and-white speckle winds down the middle of the frame."
  autoplay muted loop playsinline
  poster="/blog/scramble-videocipher-poster.webp"
  src="https://myloveydove.com/videoskillet/blog/scramble-videocipher.mp4"></video>
</div>
<figcaption><a href="/app/#preset=videoCipher&iurl=https://upload.wikimedia.org/wikipedia/commons/f/f9/%D7%A7%D7%98%D7%9C%D7%95%D7%92_1984_-_1.jpg">VideoCipher II</a></figcaption>
</figure>
<figure>
<div class="video-frame" style="--video-aspect: 4 / 3">
<video
  style="object-fit: fill"
  aria-label="Five seconds of the 1984 catalogue cover through VideoCipher II with the polarity flipped. The picture is a positive that sways gently, the small swimsuit photos are easy to make out, the colours drift through the rainbow, and the scrambler's speckled ribbon stays at the left edge."
  autoplay muted loop playsinline
  poster="/blog/scramble-videocipher-steady-poster.webp"
  src="https://myloveydove.com/videoskillet/blog/scramble-videocipher-steady.mp4"></video>
</div>
<figcaption><a href="/app/#preset=videoCipher&set=polarityFlip:1,humMod:0.3,hHold:0.03&iurl=https://upload.wikimedia.org/wikipedia/commons/f/f9/%D7%A7%D7%98%D7%9C%D7%95%D7%92_1984_-_1.jpg">Flipped back to a positive</a>, so the TV locks to the ribbon</figcaption>
</figure>
</div>

## Oak Sigma

[Oak](https://en.wikipedia.org/wiki/Oak_Industries)'s Sigma cable system also
put encrypted sound where the sync belongs, and it flipped the picture to a
negative at scene changes. We flip ours at random, every 3 to 25 seconds.

<figure>
<img loading="lazy" src="/blog/scramble-oak-sigma.webp" alt="The 1984 catalogue cover as a negative. The model is green at the head, violet across the arms, blue at the waist and magenta at the knees, and a ribbon of black-and-white speckle with wavy edges runs down the right of the frame.">
<figcaption><a href="/app/#preset=oakSigma&iurl=https://upload.wikimedia.org/wikipedia/commons/f/f9/%D7%A7%D7%98%D7%9C%D7%95%D7%92_1984_-_1.jpg">Oak Sigma</a></figcaption>
</figure>

_Sigma's timing comes from US patents
[4,336,553](https://patents.google.com/patent/US4336553A) and
[4,340,906](https://patents.google.com/patent/US4340906A), and VideoCipher II's
from Communications Technology, June 1986, page 70. We chose the data and
inversion levels ourselves._

_Photos from Wikimedia Commons under CC BY-SA 3.0, and the stills here are under
the same licence: LIZ fashion's
[1984 catalogue cover](https://commons.wikimedia.org/wiki/File:%D7%A7%D7%98%D7%9C%D7%95%D7%92_1984_-_1.jpg)
(the hero, VideoCipher II and Oak Sigma), and
[Tami Ben Ami in Gottex](<https://commons.wikimedia.org/wiki/File:Flickr_-_Government_Press_Office_(GPO)_-_Tami_Ben_Ami_in_a_Gottex_Bathing_Suit.jpg>)
by Yaakov Saar for the Israeli Government Press Office, 1980. Foghorn plays
[Pink sunglasses on swimsuit model](<https://commons.wikimedia.org/wiki/File:Pink_sunglasses_on_swimsuit_model_(6080359110).jpg>)
by Michael Dorausch, under CC BY-SA 2.0. The photo of the ON TV box is
[ONTV Box - front](https://commons.wikimedia.org/wiki/File:ONTV_Box_-_front.jpg)
by OddityArchive, under CC BY-SA 4.0. The magazine page comes from the World
Radio History archive._
