---
title: A more realistic scrambled channel
date: 2026-10-15
summary:
  We reworked the scrambled channel preset so the picture tears like a premium
  channel with no decoder, and the colour floods, bands and drops out.
image: /blog/scramble-catalogue.webp
imageAlt:
  A 1984 swimwear catalogue cover through the scrambled channel. The model and
  the grid of swimsuit photos beside her are torn into wavy slabs, with her arms
  acid green, her face violet and her legs magenta.
look: '#preset=scrambledChannel&set=scramble:0.7,scrambleMode:0,chromaGain:1.8&iurl=https://upload.wikimedia.org/wikipedia/commons/f/f9/%D7%A7%D7%98%D7%9C%D7%95%D7%92_1984_-_1.jpg'
---

We rebuilt the scrambled channel preset so it looks like a real premium channel
with no decoder! Try it:
[scrambled channel](/app/#preset=scrambledChannel&set=scramble:0.7,scrambleMode:0,chromaGain:1.8&iurl=https://upload.wikimedia.org/wikipedia/commons/f/f9/%D7%A7%D7%98%D7%9C%D7%95%D7%92_1984_-_1.jpg).

![A 1980 swimwear model in a zebra-print swimsuit and a white cape, arms spread against wood panelling, clean apart from noise and a soft cast.](/blog/scramble-before.webp)

Before: the TV still found the sync pulses, so the picture only washed out.

![The same model with the cape torn into wavy slabs, the cape pink, the wall behind her bright green and a band of red across her legs.](/blog/scramble-colour-loops.webp)

After: the picture tears and the colour comes in bands.

<div class="video-frame" style="--video-aspect: 754 / 480">
<video
  aria-label="Three seconds of the 1984 catalogue cover through the scrambled channel. The torn shape of the model holds still while her face, arms and legs cycle through green, violet, magenta and yellow, and bands of colour drop out and come back across the frame."
  autoplay muted loop playsinline
  poster="/blog/scramble-chroma-chaos-poster.webp"
  src="https://myloveydove.com/videoskillet/blog/scramble-chroma-chaos.mp4"></video>
</div>

## A turbo version

Real scrambled channels slide the picture sideways harder than our preset does,
so we also built
[turbo sync loss](/app/#preset=turboSyncLoss&iurl=https://upload.wikimedia.org/wikipedia/commons/f/f9/%D7%A7%D7%98%D7%9C%D7%95%D7%92_1984_-_1.jpg)
to match them. We made the TV's line oscillator, the clock that starts each
line, drift a few tens of hertz either side of the line rate (15,734 lines a
second). We loosened the horizontal hold, the knob that stops the picture
sliding sideways, and slowed the vertical oscillator, which starts each frame,
to 58 Hz, so the picture wraps around the edge.

![The 1984 catalogue cover with bands of the picture slid sideways and wrapped round the edge. The grid of swimsuit photos is torn into wavy columns, and the colour is flooded pink, green and violet.](/blog/scramble-turbo-sync-loss.webp)

## How the TV loses its place

A scrambler works on the sync pulses, the short dips at the start of every line
that tell the TV where the line begins. A premium channel scrambled the program
after the studio had mixed it, because the studio's switcher needs clean sync on
every input to cut between them. We did the same, so you'll find the scrambler
as **sync suppression** and **system** in the **Cable / Wiring** group of
**Channel**.

Nothing in the TV knows the channel is scrambled. The tearing and the flooded
colour come from the TV hunting for pulses it can't find, and we set its **sync
slicer**, **horizontal hold** and **vertical hold** to decide how it hunts.

To scramble a single input before the mix, use **A sync suppression** in Source
A.

## Why the colour looks right

In our first tries we added faults straight to the colour, and they looked fake.
The real cable scramblers left the colour alone and only weakened the sync, so
we did the same, and the colour went wrong by itself. Without sync, the TV looks
for its colour reference, the
[burst](https://en.wikipedia.org/wiki/Color_burst), in the wrong part of each
line. Its colour gain circuit, the ACC (automatic colour control), averages the
burst over 30 lines, and its hue circuit, the colour
[PLL](https://en.wikipedia.org/wiki/Phase-locked_loop), averages it over 40, so
one bad reading shifts the colour of a whole band. We let the TV's
[colour crystal](https://en.wikipedia.org/wiki/Crystal_oscillator) (the quartz
that keeps its colour timing) drift slowly, and that slides the bands down the
screen.

## The box on a weak signal

Subscribers rented a descrambler box to watch these channels, and we made it
miss its timing pulses on a weak signal, so some lines reach the TV still
scrambled! Try
[Foghorn](/app/#set=scramble:1,scrambleMode:3,decoderDb:10,rfSnow:0.14,hHold:0.08,syncSlicer:2,agc:1,chromaGain:1.5,crtSat:1.4,noiseIre:2,hDetuneHz:4,hvSagUs:14,hvRing:0.2,afpcLagLines:40,humMod:0.3,scDetuneKHz:0.06,burstLock:0.3,accLagLines:30,matrixClip:1,ghostGain:0.1,ghostDelayUs:1.2&mod=rfSnow:lorenz:0.15:0.12,hDetuneHz:lorenz:0.25:0.0015,hvSagUs:lorenz:0.15:0.05&iurl=https://upload.wikimedia.org/wikipedia/commons/4/40/Pink_sunglasses_on_swimsuit_model_%286080359110%29.jpg).

<figure>
<a href="/app/#set=scramble:1,scrambleMode:3,decoderDb:10,rfSnow:0.14,hHold:0.08,syncSlicer:2,agc:1,chromaGain:1.5,crtSat:1.4,noiseIre:2,hDetuneHz:4,hvSagUs:14,hvRing:0.2,afpcLagLines:40,humMod:0.3,scDetuneKHz:0.06,burstLock:0.3,accLagLines:30,matrixClip:1,ghostGain:0.1,ghostDelayUs:1.2&mod=rfSnow:lorenz:0.15:0.12,hDetuneHz:lorenz:0.25:0.0015,hvSagUs:lorenz:0.15:0.05&iurl=https://upload.wikimedia.org/wikipedia/commons/4/40/Pink_sunglasses_on_swimsuit_model_%286080359110%29.jpg"><video style="aspect-ratio: 754 / 480; object-fit: cover; margin: 0; width: 100%;" autoplay muted loop playsinline aria-label="A smiling woman in sunglasses, her face sweeping through magenta, blue and green, cut by grey streaks, with the right edge of the picture tearing and bending." poster="/blog/descrambler-foghorn-poster.webp" src="https://myloveydove.com/videoskillet/blog/descrambler-foghorn.mp4"></video></a>
</figure>

The box took its timing from pulses that the cable company sent on the
[sound carrier](https://en.wikipedia.org/wiki/NTSC), the separate radio signal
for the channel's audio. The sound carrier is much weaker than the picture, so
at the far end of a long cable run, or on a line split between several TVs, the
box misses some pulses while the picture is still watchable. On each line whose
pulse it misses, the box leaves the gap between lines turned down. Where the
picture tears, the gap comes on screen as a black band, and each missed line
crosses that band in light grey and roughens the torn edge. **weak signal
(snow)** sets how weak the signal is.

<figure>
<video style="aspect-ratio: 752 / 480; object-fit: cover; margin: 0; width: 100%;" autoplay muted loop playsinline aria-label="The right half of the sunglasses picture, twice, side by side. On the left the black band at the torn edge is solid and its edge is smooth. On the right the same band is combed with light grey lines and its edge is ragged." poster="/blog/descrambler-missed-pulses-poster.webp" src="https://myloveydove.com/videoskillet/blog/descrambler-missed-pulses.mp4"></video>
<figcaption>The right half of the same Foghorn take, twice. On the left we made the box hear every pulse. On the right it misses them as it does in Foghorn, and the lines it misses comb through the black band.</figcaption>
</figure>

For Foghorn we drove the snow with a slow chaotic oscillator, so the streaks
come and go at irregular intervals, added the drifting line oscillator from
turbo sync loss and mains hum to bend the black band, and left the colour
unlocked so the hues sweep through the rainbow. Radio-Electronics explained the
trick to readers building their own decoders: "the sync signal is amplitude
modulated onto the sound carrier"
([February 1987, page 44](https://www.worldradiohistory.com/Archive-Radio-Electronics/80s/1987/Radio-Electronics-1987-02.pdf)),
and three years earlier described the same "streaking horizontal lines" from a
home-built box that triggered at the wrong moments
([February 1984, page 49](https://www.worldradiohistory.com/Archive-Radio-Electronics/80s/1984/Radio_Electronics_February_1984.CV01.pdf)).

## Update, 1 November 2026

We simulated the gate that
[General Instrument](https://en.wikipedia.org/wiki/General_Instrument) and
[Jerrold](https://en.wikipedia.org/wiki/Jerrold_Electronics) built into cable
[head-ends](https://en.wikipedia.org/wiki/Cable_television_headend), the
equipment that sends the channels down the cable. It turned the broadcast signal
down 6 dB (to half its strength) in the gap between lines. That gap shows up as
a grey bar, and the TV turns up the colour to make up for the weak burst until
it floods. The links above still open the version this post describes, and you
can
[open the new one](/app/#preset=scrambledChannel&iurl=https://upload.wikimedia.org/wikipedia/commons/f/f9/%D7%A7%D7%98%D7%9C%D7%95%D7%92_1984_-_1.jpg).

<figure style="margin: 1.5rem 0;">
<img style="margin: 0; width: 100%; aspect-ratio: 1480 / 1012; background: white;" loading="lazy" src="/blog/radio-electronics-1987-tri-mode-fig1.webp" alt="A waveform diagram that draws one stretch of signal three times, labelled clear, 6dB and 10dB. We drew each row's black level as a dashed blue line and pointed a blue arrow at its sync pulse. In the clear row the arrow is labelled sync below black and the pulse dips under the line. In the 6dB row it is labelled sync at black and the pulse rests on the line. In the 10dB row it is labelled sync above black and the whole gap floats over the line.">
<figcaption>Fig. 1 from Radio-Electronics, February 1987, page 44, drawing one channel at its clear, 6 dB and 10 dB scrambling levels. We added the blue marks. A TV finds each line by the sync pulse that dips below black, and at 6 dB and 10 dB the scrambler lifts the pulse to black or above it, where the TV can't find it.</figcaption>
</figure>

## Update, 11 November 2026

We've since made more scramblers:
[Oak Sigma and VideoCipher II](/blog/oak-sigma-and-videocipher/).

_Photos from Wikimedia Commons under CC BY-SA 3.0, and the stills here are under
the same licence: LIZ fashion's
[1984 catalogue cover](https://commons.wikimedia.org/wiki/File:%D7%A7%D7%98%D7%9C%D7%95%D7%92_1984_-_1.jpg)
(top and animation), and
[Tami Ben Ami in Gottex](<https://commons.wikimedia.org/wiki/File:Flickr_-_Government_Press_Office_(GPO)_-_Tami_Ben_Ami_in_a_Gottex_Bathing_Suit.jpg>)
by Yaakov Saar for the Israeli Government Press Office, 1980. Foghorn plays
[Pink sunglasses on swimsuit model](<https://commons.wikimedia.org/wiki/File:Pink_sunglasses_on_swimsuit_model_(6080359110).jpg>)
by Michael Dorausch, under CC BY-SA 2.0, and the clips of it here are under the
same licence. The magazine pages come from the World Radio History archive._
